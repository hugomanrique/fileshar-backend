import mongoose, { Document, Schema } from 'mongoose'
import { IClient } from './Client'
import { actorSnapshotSchema, IActorSnapshot } from './Actor'

export interface IProduct {
  id: string
  tipo: string
  cantidad: number
  diseno?: string
  tela?: string
  tecnica?: string[]
  especial?: boolean
  tieneReferencia?: boolean
  referenciaArchivo?: string
  tipoFigura?: string
  distribucionTallas?: {
    genero: string
    talla: string
    cantidad: number
  }[]
  personalizaciones?: {
    id: string
    genero: string
    talla: string
    nombre: string
    numero: string
    cantidad: number
  }[]
}

export interface IOrder extends Document {
  cliente: mongoose.Types.ObjectId | IClient
  productos: IProduct[]
  comentarios: {
    texto: string
    importancia: 'Verde' | 'Amarillo' | 'Naranja' | 'Rojo'
    fecha: Date
    autor?: IActorSnapshot
  }[]
  fecha: Date
  status: string
  velocidad: 'Rápido' | 'Medio' | 'Lento'
  bloqueado: boolean
  fechaBloqueo?: Date
  creadoPor?: IActorSnapshot
  bloqueadoPor?: IActorSnapshot
}

const productSchema = new Schema({
  id: { type: String },
  tipo: { type: String, required: true },
  cantidad: { type: Number, required: true },
  diseno: { type: String },
  tela: { type: String },
  tecnica: { type: [String] },
  especial: { type: Boolean },
  tieneReferencia: { type: Boolean },
  referenciaArchivo: { type: String },
  tipoFigura: { type: String },
  distribucionTallas: [
    {
      genero: { type: String },
      talla: { type: String },
      cantidad: { type: Number },
    },
  ],
  personalizaciones: [
    {
      id: { type: String },
      genero: { type: String },
      talla: { type: String },
      nombre: { type: String },
      numero: { type: String },
      cantidad: { type: Number },
    },
  ],
})

const orderSchema = new Schema(
  {
    cliente: { type: Schema.Types.ObjectId, ref: 'Client', required: true },
    productos: [productSchema],
    comentarios: [
      {
        texto: { type: String, required: true },
        importancia: {
          type: String,
          enum: ['Verde', 'Amarillo', 'Naranja', 'Rojo'],
          default: 'Verde',
        },
        fecha: { type: Date, default: Date.now },
        autor: { type: actorSnapshotSchema },
      },
    ],
    fecha: { type: Date, default: Date.now },
    status: { type: String, default: 'Pendiente' },
    velocidad: {
      type: String,
      enum: ['Rápido', 'Medio', 'Lento'],
      default: 'Lento',
    },
    bloqueado: { type: Boolean, default: false },
    fechaBloqueo: { type: Date },
    creadoPor: { type: actorSnapshotSchema },
    bloqueadoPor: { type: actorSnapshotSchema },
  },
  { timestamps: true }
)

export default mongoose.model<IOrder>('Order', orderSchema)
