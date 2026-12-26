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
    innings: {
      type: Number,
      required: true,
      enum: [1, 2]
    },
    over: {
      type: Number,
      required: true,
      min: 1,
      max: 20
    },
    userId: {
      type: String,
      required: true
    },
    bucket: {
      type: String,
      required: true,
      enum: ['0-5', '6-10', '11+']
    },
    points: {
      type: Number,
      default: 0
    }
  },
  { timestamps: true }
);

// One prediction per fan for each over of each demo-match round.
predictionSchema.index(
  { matchId: 1, roundId: 1, innings: 1, over: 1, userId: 1 },
  { unique: true, name: 'one_prediction_per_over_per_user' }
);

const Prediction = mongoose.model('Prediction', predictionSchema);
export default Prediction;