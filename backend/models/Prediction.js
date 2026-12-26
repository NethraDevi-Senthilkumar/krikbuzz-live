import mongoose from 'mongoose';

const predictionSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      index: true
    },
    roundId: {
  type: Number,
  required: true
},
    userId: {
      type: String,
      required: true
    },
    predictedWinner: {
      type: String,
      required: true,
      enum: ['India', 'Australia']
    },
    points: {
      type: Number,
      default: 0
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  },
  { timestamps: true }
);

predictionSchema.index(
  { matchId: 1, roundId: 1, userId: 1 },
  { unique: true }
);

const Prediction = mongoose.model('Prediction', predictionSchema);

export default Prediction;