import { Request, Response } from 'express'
import busboy from 'busboy'
import path from 'path'
import fs from 'fs'
import Client from '../models/Client'
import Order, { IOrder } from '../models/Order'
import { getUploadFilePath, getUploadRelativePath } from '../config/uploads'
import { toActorSnapshot } from '../middleware/auth'

const LOCKED_MESSAGE = 'El pedido está bloqueado y no admite cambios ni anotaciones.'

const MIME_TO_EXT: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
}

const buildSafeUploadFilename = (filename: string | undefined, mimeType: string | undefined): string => {
  const base = path.basename((filename || '').trim())
  const extFromMime = mimeType ? MIME_TO_EXT[mimeType.toLowerCase()] || '' : ''
  if (!base) {
    return `referencia${extFromMime || '.png'}`
  }
  if (!path.extname(base) && extFromMime) {
    return `${base}${extFromMime}`
  }
  return base
}

// Responde 423 (Locked) si el pedido está bloqueado. Devuelve true si se rechazó.
const rejectIfLocked = (order: IOrder, res: Response): boolean => {
  if (order.bloqueado) {
    res.status(423).json({ message: LOCKED_MESSAGE })
    return true
  }
  return false
}

export const createOrder = async (req: Request, res: Response): Promise<void> => {
  const bb = busboy({
    headers: req.headers,
    limits: {
      fileSize: 6 * 1024 * 1024 * 1024, // 6 GB
    },
  })

  const fields: any = {}
  const filesData: any = {}

  bb.on('file', (name, file, info) => {
    const { filename, mimeType } = info
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9)
    const safeFilename = buildSafeUploadFilename(filename, mimeType)
    const saveName = uniqueSuffix + '-' + safeFilename
    const saveTo = getUploadFilePath('orders', saveName)
    const relativePath = getUploadRelativePath('orders', saveName)

    filesData[name] = {
      originalname: safeFilename,
      filename: saveName,
      path: relativePath,
      fullPath: saveTo,
    }

    const writeStream = fs.createWriteStream(saveTo)
    writeStream.on('error', (err) => {
      console.error('Error writing order file:', err)
    })
    file.pipe(writeStream)
  })

  bb.on('field', (name, val) => {
    fields[name] = val
  })

  bb.on('close', async () => {
    try {
      let payload: any = {}
      let productosData: any[] = []
      let clienteData: any = {}

      // If they send data as strings, we parse it
      if (fields.payload) {
        payload = JSON.parse(fields.payload)
        clienteData = payload.cliente || {}
        productosData = payload.productos || []
      } else {
        if (fields.cliente) clienteData = JSON.parse(fields.cliente)
        if (fields.productos) productosData = JSON.parse(fields.productos)
      }

      // 1. Process Client
      let client = null
      const sanitizedTelefono = clienteData.telefono != null ? String(clienteData.telefono).replace(/\s+/g, '') : undefined
      const sanitizedIdentificacion = clienteData.identificacion != null ? String(clienteData.identificacion).replace(/\s+/g, '') : undefined

      if (sanitizedTelefono) {
        client = await Client.findOne({ celular: sanitizedTelefono })
      } else if (sanitizedIdentificacion) {
        client = await Client.findOne({ identificacion: sanitizedIdentificacion })
      }

      if (!client) {
        client = new Client({
          nombre: clienteData.nombre || 'Unknown Client',
          identificacion: sanitizedIdentificacion,
          email: clienteData.correo, // Map correo to email
          celular: sanitizedTelefono,
          direccion: clienteData.direccion,
          tipo: clienteData.tipo,
        })
        await client.save()
      } else {
        // Update client info if it changed
        let updated = false
        if (clienteData.correo && client.email !== clienteData.correo) {
          client.email = clienteData.correo
          updated = true
        }
        if (clienteData.direccion && client.direccion !== clienteData.direccion) {
          client.direccion = clienteData.direccion
          updated = true
        }
        if (sanitizedIdentificacion && client.identificacion !== sanitizedIdentificacion) {
          client.identificacion = sanitizedIdentificacion
          updated = true
        }
        if (clienteData.tipo && client.tipo !== clienteData.tipo) {
          client.tipo = clienteData.tipo
          updated = true
        }
        if (updated) {
          await client.save()
        }
      }

      // Force date to be America/Bogotá time (stored as fake UTC to match the rest of app)
      const now = new Date()
      const bogotaString = now.toLocaleString('en-US', {
        timeZone: 'America/Bogota',
      })
      const dateBogota = new Date(bogotaString + ' UTC')

      // 2. Process Products and attach files
      const productosForOrder = productosData.map((prod: any) => {
        let referenciaArchivo = ''
        const fileField = `referencia_${prod.id}`
        if (filesData[fileField]) {
          referenciaArchivo = filesData[fileField].path
        }

        return {
          id: prod.id,
          tipo: prod.tipo,
          cantidad: prod.cantidad,
          diseno: prod.diseno,
          tela: prod.tela,
          tecnica: prod.tecnica,
          especial: prod.especial,
          tieneReferencia: prod.tieneReferencia,
          referenciaArchivo: referenciaArchivo,
          tipoFigura: prod.tipoFigura,
          distribucionTallas: prod.distribucionTallas || [],
          personalizaciones: prod.personalizaciones || [],
        }
      })

      // 3. Create Order
      const velocidadVal = payload.velocidad || fields.velocidad || 'Lento'
      const newOrder = new Order({
        cliente: client._id,
        productos: productosForOrder,
        status: 'Pendiente',
        fecha: dateBogota,
        velocidad: velocidadVal,
        creadoPor: toActorSnapshot(req.user),
      })

      await newOrder.save()

      res.status(201).json({
        message: 'Order created successfully',
        order: newOrder,
      })
    } catch (error) {
      console.error('Create order error:', error)
      res.status(500).json({ message: 'Server error creating order' })
    }
  })

  req.pipe(bb)
}

export const getOrders = async (req: Request, res: Response): Promise<void> => {
  try {
    const { fecha, incluirEntregados, soloEntregados } = req.query
    const filter: any = {}

    if (soloEntregados === 'true') {
      filter.status = 'Entregado'
    } else if (incluirEntregados !== 'true') {
      filter.status = { $ne: 'Entregado' }
    }

    if (fecha) {
      const startDate = new Date(fecha as string)
      const endDate = new Date(fecha as string)
      endDate.setDate(endDate.getDate() + 1)
      filter.fecha = { $gte: startDate, $lt: endDate }
    }

    const orders = await Order.find(filter).populate('cliente').sort({ fecha: -1 })
    res.status(200).json(orders)
  } catch (error) {
    console.error('Error fetching orders:', error)
    res.status(500).json({ message: 'Server error fetching orders' })
  }
}

export const addOrderComment = async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params
  const { texto, importancia } = req.body

  if (!texto) {
    res.status(400).json({ message: 'El comentario no puede estar vacío.' })
    return
  }

  try {
    const order = await Order.findById(id)
    if (!order) {
      res.status(404).json({ message: 'Order not found' })
      return
    }

    if (rejectIfLocked(order, res)) return

    order.comentarios.push({
      texto,
      importancia: importancia || 'Verde',
      fecha: new Date(),
      autor: toActorSnapshot(req.user),
    })

    await order.save()
    res.status(200).json({ message: 'Comentario agregado', order })
  } catch (error) {
    console.error('Error adding comment:', error)
    res.status(500).json({ message: 'Server error adding comment' })
  }
}

export const updateProductTallas = async (req: Request, res: Response): Promise<void> => {
  const { id, productId } = req.params
  const { distribucionTallas } = req.body

  if (!distribucionTallas || !Array.isArray(distribucionTallas)) {
    res.status(400).json({ message: 'Distribución de tallas inválida.' })
    return
  }

  try {
    const order = await Order.findById(id)
    if (!order) {
      res.status(404).json({ message: 'Order not found' })
      return
    }

    if (rejectIfLocked(order, res)) return

    const product = order.productos.find((p) => p.id === productId)
    if (!product) {
      res.status(404).json({ message: 'Product not found in order' })
      return
    }

    product.distribucionTallas = distribucionTallas
    product.cantidad = distribucionTallas.reduce((acc: number, t: any) => acc + (Number(t.cantidad) || 0), 0)

    // Ensure the array correctly acts as modified for mongoose
    order.markModified('productos')

    const bogotaString = new Date().toLocaleString('en-US', { timeZone: 'America/Bogota' })
    const dateBogota = new Date(bogotaString + ' UTC')

    const newTallasText = distribucionTallas.map((t) => `${t.talla}: ${t.cantidad}`).join(', ')
    const comentarioTexto = `Se actualizaron las tallas del producto ${product.tipo}. Nuevas tallas: ${newTallasText.length ? newTallasText : 'Ninguna'}`

    order.comentarios.push({
      texto: comentarioTexto,
      importancia: 'Amarillo',
      fecha: dateBogota,
      autor: toActorSnapshot(req.user),
    })

    await order.save()

    res.status(200).json({ message: 'Tallas actualizadas', order })
  } catch (error) {
    console.error('Error updating tallas:', error)
    res.status(500).json({ message: 'Server error updating tallas' })
  }
}

export const updateProductPersonalizaciones = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const { id, productId } = req.params
  const { personalizaciones } = req.body

  if (!personalizaciones || !Array.isArray(personalizaciones)) {
    res.status(400).json({ message: 'Personalizaciones inválidas.' })
    return
  }

  try {
    const order = await Order.findById(id)
    if (!order) {
      res.status(404).json({ message: 'Order not found' })
      return
    }

    if (rejectIfLocked(order, res)) return

    const product = order.productos.find((p) => p.id === productId)
    if (!product) {
      res.status(404).json({ message: 'Product not found in order' })
      return
    }

    product.personalizaciones = personalizaciones

    order.markModified('productos')

    const bogotaString = new Date().toLocaleString('en-US', { timeZone: 'America/Bogota' })
    const dateBogota = new Date(bogotaString + ' UTC')

    const comentarioTexto = `Se actualizaron las personalizaciones del producto ${product.tipo}.`

    order.comentarios.push({
      texto: comentarioTexto,
      importancia: 'Amarillo',
      fecha: dateBogota,
      autor: toActorSnapshot(req.user),
    })

    await order.save()

    res.status(200).json({ message: 'Personalizaciones actualizadas', order })
  } catch (error) {
    console.error('Error updating personalizaciones:', error)
    res.status(500).json({ message: 'Server error updating personalizaciones' })
  }
}

export const updateOrderStatus = async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params
  const { status } = req.body

  if (!status) {
    res.status(400).json({ message: 'El estado es requerido.' })
    return
  }

  try {
    const order = await Order.findById(id)
    if (!order) {
      res.status(404).json({ message: 'Order not found' })
      return
    }

    const oldStatus = order.status
    if (oldStatus === status) {
      res.status(200).json({ message: 'El estado es el mismo', order })
      return
    }

    order.status = status

    const bogotaString = new Date().toLocaleString('en-US', { timeZone: 'America/Bogota' })
    const dateBogota = new Date(bogotaString + ' UTC')

    order.comentarios.push({
      texto: `El estado de la orden cambió de "${oldStatus}" a "${status}".`,
      importancia: 'Amarillo',
      fecha: dateBogota,
      autor: toActorSnapshot(req.user),
    })

    await order.save()

    res.status(200).json({ message: 'Estado de la orden actualizado', order })
  } catch (error) {
    console.error('Error updating order status:', error)
    res.status(500).json({ message: 'Server error updating order status' })
  }
}

export const updateProductImage = async (req: Request, res: Response): Promise<void> => {
  const { id, productId } = req.params

  const bb = busboy({
    headers: req.headers,
    limits: {
      fileSize: 6 * 1024 * 1024 * 1024,
    },
  })

  let filesData: any = null

  bb.on('file', (name, file, info) => {
    const { filename, mimeType } = info
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9)
    const safeFilename = buildSafeUploadFilename(filename, mimeType)
    const saveName = uniqueSuffix + '-' + safeFilename
    const saveTo = getUploadFilePath('orders', saveName)
    const relativePath = getUploadRelativePath('orders', saveName)

    filesData = {
      filename: saveName,
      originalname: safeFilename,
      path: relativePath,
      fullPath: saveTo,
    }

    const writeStream = fs.createWriteStream(saveTo)
    writeStream.on('error', (err) => {
      console.error('Error writing order product image:', err)
    })
    file.pipe(writeStream)
  })

  bb.on('close', async () => {
    if (!filesData) {
      res.status(400).json({ message: 'No image uploaded' })
      return
    }

    try {
      const order = await Order.findById(id)
      if (!order) {
        fs.unlink(filesData.fullPath, () => {})
        res.status(404).json({ message: 'Order not found' })
        return
      }

      if (order.bloqueado) {
        fs.unlink(filesData.fullPath, () => {})
        res.status(423).json({ message: LOCKED_MESSAGE })
        return
      }

      const product = order.productos.find((p) => p.id === productId)
      if (!product) {
        fs.unlink(filesData.fullPath, () => {})
        res.status(404).json({ message: 'Product not found in order' })
        return
      }

      const oldImage = product.tieneReferencia

      product.referenciaArchivo = filesData.path
      product.tieneReferencia = true

      order.markModified('productos')

      const bogotaString = new Date().toLocaleString('en-US', { timeZone: 'America/Bogota' })
      const dateBogota = new Date(bogotaString + ' UTC')

      order.comentarios.push({
        texto: oldImage
          ? `Se reemplazó la imagen de diseño del producto ${product.tipo}.`
          : `Se agregó una imagen de diseño al producto ${product.tipo}.`,
        importancia: 'Amarillo',
        fecha: dateBogota,
        autor: toActorSnapshot(req.user),
      })

      await order.save()

      res.status(200).json({ message: 'Image updated successfully', order })
    } catch (error) {
      console.error('Update image error:', error)
      res.status(500).json({ message: 'Server error updating product image' })
    }
  })

  req.pipe(bb)
}

export const updateOrderVelocidad = async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params
  const { velocidad } = req.body

  if (!velocidad || !['Rápido', 'Medio', 'Lento'].includes(velocidad)) {
    res.status(400).json({ message: 'Velocidad inválida.' })
    return
  }

  try {
    const order = await Order.findById(id)
    if (!order) {
      res.status(404).json({ message: 'Order not found' })
      return
    }

    if (rejectIfLocked(order, res)) return

    const oldVelocidad = order.velocidad || 'Lento'
    if (oldVelocidad === velocidad) {
      res.status(200).json({ message: 'La velocidad es la misma', order })
      return
    }

    order.velocidad = velocidad as 'Rápido' | 'Medio' | 'Lento'

    const bogotaString = new Date().toLocaleString('en-US', { timeZone: 'America/Bogota' })
    const dateBogota = new Date(bogotaString + ' UTC')

    order.comentarios.push({
      texto: `La velocidad de la orden cambió de "${oldVelocidad}" a "${velocidad}".`,
      importancia: 'Amarillo',
      fecha: dateBogota,
      autor: toActorSnapshot(req.user),
    })

    await order.save()

    res.status(200).json({ message: 'Velocidad de la orden actualizada', order })
  } catch (error) {
    console.error('Error updating order velocidad:', error)
    res.status(500).json({ message: 'Server error updating order velocidad' })
  }
}

export const lockOrder = async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params

  try {
    const order = await Order.findById(id)
    if (!order) {
      res.status(404).json({ message: 'Order not found' })
      return
    }

    if (order.bloqueado) {
      res.status(200).json({ message: 'El pedido ya estaba bloqueado', order })
      return
    }

    const bogotaString = new Date().toLocaleString('en-US', { timeZone: 'America/Bogota' })
    const dateBogota = new Date(bogotaString + ' UTC')

    const actor = toActorSnapshot(req.user)
    order.bloqueado = true
    order.fechaBloqueo = dateBogota
    order.bloqueadoPor = actor
    order.comentarios.push({
      texto: 'El pedido fue bloqueado. Ya no admite cambios ni anotaciones.',
      importancia: 'Rojo',
      fecha: dateBogota,
      autor: actor,
    })

    await order.save()

    res.status(200).json({ message: 'Pedido bloqueado', order })
  } catch (error) {
    console.error('Error locking order:', error)
    res.status(500).json({ message: 'Server error locking order' })
  }
}
