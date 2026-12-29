import mongoose, { Document, Schema } from 'mongoose'
import { PermissionKey } from '../config/permissions'

export interface IRole extends Document {
  nombre: string
  slug: string
  descripcion?: string
  permisos: PermissionKey[]
  esAdminTotal: boolean
  createdAt?: Date
  updatedAt?: Date
}

const roleSchema = new Schema<IRole>(
  {
    nombre: { type: String, required: true, trim: true, unique: true },
    slug: { type: String, required: true, trim: true, lowercase: true, unique: true },
    descripcion: { type: String, default: '' },
    permisos: { type: [String], default: [] },
    esAdminTotal: { type: Boolean, default: false },
  },
  { timestamps: true },
)

export default mongoose.model<IRole>('Role', roleSchema)
