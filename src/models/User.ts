import mongoose, { Document, Schema } from 'mongoose'
import { IRole } from './Role'
import { actorSnapshotSchema, IActorSnapshot } from './Actor'

export interface IUser extends Document {
  nombre: string
  username: string
  passwordHash: string
  role: mongoose.Types.ObjectId | IRole
  activo: boolean
  ultimoAcceso?: Date
  creadoPor?: IActorSnapshot
  createdAt?: Date
  updatedAt?: Date
}

const userSchema = new Schema<IUser>(
  {
    nombre: { type: String, required: true, trim: true },
    username: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
      index: true,
    },
    passwordHash: { type: String, required: true, select: false },
    role: { type: Schema.Types.ObjectId, ref: 'Role', required: true },
    activo: { type: Boolean, default: true },
    ultimoAcceso: { type: Date },
    creadoPor: { type: actorSnapshotSchema },
  },
  { timestamps: true },
)

export default mongoose.model<IUser>('User', userSchema)
