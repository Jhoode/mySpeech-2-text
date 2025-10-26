require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const AWS = require('aws-sdk');
const { v4: uuidv4 } = require('uuid');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(bodyParser.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, '/')));

// Configure AWS
AWS.config.update({
  accessKeyId: process.env.AWS_ACCESS_KEY_ID,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  region: process.env.AWS_REGION || 'us-east-1'
});

const s3 = new AWS.S3();

// Routes
app.post('/api/save-transcription', async (req, res) => {
  try {
    const { text, language } = req.body;
    
    if (!text) {
      return res.status(400).json({ error: 'No transcription text provided' });
    }
    
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `transcription-${timestamp}-${uuidv4().substring(0, 8)}.txt`;
    
    const params = {
      Bucket: process.env.S3_BUCKET_NAME,
      Key: filename,
      Body: text,
      ContentType: 'text/plain',
      Metadata: {
        'language': language || 'en-US',
        'timestamp': timestamp
      }
    };
    
    const uploadResult = await s3.upload(params).promise();
    
    res.json({
      success: true,
      message: 'Transcription saved to S3',
      fileUrl: uploadResult.Location,
      filename: filename
    });
  } catch (error) {
    console.error('Error saving to S3:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to save transcription',
      error: error.message
    });
  }
});

// Get list of saved transcriptions
app.get('/api/transcriptions', async (req, res) => {
  try {
    const params = {
      Bucket: process.env.S3_BUCKET_NAME,
      MaxKeys: 100
    };
    
    const listResult = await s3.listObjectsV2(params).promise();
    
    const transcriptions = listResult.Contents.map(item => ({
      key: item.Key,
      lastModified: item.LastModified,
      size: item.Size,
      url: `https://${process.env.S3_BUCKET_NAME}.s3.amazonaws.com/${encodeURIComponent(item.Key)}`
    }));
    
    res.json({
      success: true,
      transcriptions
    });
  } catch (error) {
    console.error('Error listing S3 objects:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to list transcriptions',
      error: error.message
    });
  }
});

// Serve the main HTML file
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// Start server
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Access the application at http://localhost:${PORT}`);
});