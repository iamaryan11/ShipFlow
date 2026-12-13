import mongoose from 'mongoose';
const { Schema } = mongoose;

const projectSchema = new Schema({
    name: {
        type: String,
        required: true,
        trim: true,
        minLength: 3,
        maxLength: 50,
    },
    repoUrl: {
        type: String,
        required: true,
        trim: true,
    },
    subdomain: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true,
    },
    port: {
        type: Number,
    },
    containerId: {
        type: String,
    },
    containerName: {
        type: String,
    },
    status: {
        type: String,
        enum: ['Idle', 'Queue', 'Building', 'Deploying', 'Reverse Proxy in progress', 'Ready', 'Failed', 'Stopped'],
        default: 'Queue',
    },
    envVariables: [{
        key: String,
        value: String
    }],
    internalPort: {
        type: String,
        default: '8000',
    },
    liveUrl: {
        type: String,
    },
    owner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
    },
    rootDirectory: {
        type: String,
        default: '.',
        trim: true,
    },
    startCommand: {
    type: String,
    default: '',
    trim: true
}
}, { timestamps: true });

export const Project = mongoose.model('project', projectSchema);