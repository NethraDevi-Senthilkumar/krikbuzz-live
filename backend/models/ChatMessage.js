import mongoose from 'mongoose';

const chatMessageSchema = new mongoose.Schema({
  matchId: {
    type: String,
    required: true,
    index: true
  },
  userId: {
    type: String,
    required: true
  },
  message: {
    type: String,
    required: true,
    maxlength: 300
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

export default mongoose.model('ChatMessage', chatMessageSchema);