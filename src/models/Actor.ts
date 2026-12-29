import mongoose, { Schema } from 'mongoose'

export interface IActorSnapshot {
  userId?: mongoose.Types.ObjectId | string
  nombre: string
  username: string
}

export const actorSnapshotSchema = new Schema<IActorSnapshot>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User' },
    nombre: { type: String },
    username: { type: String },
  },
  { _id: false },
)
