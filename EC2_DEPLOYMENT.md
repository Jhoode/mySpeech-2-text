# AWS EC2 Deployment Instructions

This guide explains how to deploy the Speech-to-Text application on AWS EC2 and integrate it with S3.

## Prerequisites

1. AWS Account with access to EC2 and S3 services
2. AWS CLI installed and configured on your local machine
3. Basic knowledge of AWS services

## Step 1: Set Up S3 Bucket

1. Log in to the AWS Management Console
2. Navigate to S3 service
3. Create a new bucket:
   - Click "Create bucket"
   - Enter a unique bucket name (e.g., `speech-to-text-transcriptions`)
   - Select the region closest to your users
   - Configure bucket settings (recommended: Block all public access OFF)
   - Enable versioning if needed
   - Click "Create bucket"
4. Set up CORS for your bucket:
   - Select your bucket and go to the "Permissions" tab
   - Scroll down to "Cross-origin resource sharing (CORS)"
   - Add the following configuration:
   ```json
   [
     {
       "AllowedHeaders": ["*"],
       "AllowedMethods": ["GET", "PUT", "POST", "DELETE"],
       "AllowedOrigins": ["*"],
       "ExposeHeaders": []
     }
   ]
   ```
   - Click "Save changes"

## Step 2: Launch EC2 Instance

1. Navigate to EC2 service in AWS Management Console
2. Click "Launch Instance"
3. Choose an Amazon Machine Image (AMI):
   - Recommended: Amazon Linux 2 or Ubuntu Server 20.04 LTS
4. Choose an Instance Type:
   - Recommended: t2.micro (eligible for free tier)
5. Configure Instance:
   - Leave default settings or adjust as needed
6. Add Storage:
   - Default 8GB is sufficient for this application
7. Add Tags (optional):
   - Key: Name, Value: speech-to-text-app
8. Configure Security Group:
   - Create a new security group
   - Add rules:
     - SSH: Port 22, Source: Your IP
     - HTTP: Port 80, Source: Anywhere
     - HTTPS: Port 443, Source: Anywhere
     - Custom TCP: Port 3000, Source: Anywhere (for development)
9. Review and Launch
10. Create or select an existing key pair for SSH access
11. Launch Instance

## Step 3: Configure IAM Role for EC2

1. Navigate to IAM service
2. Create a new role:
   - Select EC2 as the service
   - Add permissions: AmazonS3FullAccess (or create a custom policy with limited permissions)
   - Name the role (e.g., EC2-S3-Access)
3. Attach the role to your EC2 instance:
   - Go to EC2 dashboard
   - Select your instance
   - Actions > Security > Modify IAM role
   - Select the role you created
   - Save

## Step 4: Connect to EC2 Instance

```bash
ssh -i /path/to/your-key.pem ec2-user@your-instance-public-dns
```

## Step 5: Install Dependencies

```bash
# Update system packages
sudo yum update -y   # For Amazon Linux
# OR
sudo apt update && sudo apt upgrade -y   # For Ubuntu

# Install Node.js
curl -sL https://rpm.nodesource.com/setup_16.x | sudo bash -   # For Amazon Linux
# OR
curl -sL https://deb.nodesource.com/setup_16.x | sudo -E bash -   # For Ubuntu
sudo apt install -y nodejs   # For Ubuntu
# OR
sudo yum install -y nodejs   # For Amazon Linux

# Install Git
sudo yum install git -y   # For Amazon Linux
# OR
sudo apt install git -y   # For Ubuntu

# Install PM2 (process manager)
sudo npm install -g pm2
```

## Step 6: Deploy Application

```bash
# Clone your repository or upload files
git clone https://your-repository-url.git
# OR
# Create application directory
mkdir -p ~/speech-to-text-app

# Navigate to application directory
cd ~/speech-to-text-app

# Install dependencies
npm install

# Create .env file
cp .env.example .env
nano .env   # Edit with your AWS credentials and S3 bucket name
```

## Step 7: Configure Environment Variables

Edit the .env file with your AWS configuration:

```
AWS_ACCESS_KEY_ID=your_access_key_id
AWS_SECRET_ACCESS_KEY=your_secret_access_key
AWS_REGION=your_region
S3_BUCKET_NAME=your-bucket-name
PORT=3000
```

Note: If you set up IAM role correctly, you don't need to specify AWS credentials.

## Step 8: Start the Application

```bash
# Start the application with PM2
pm2 start server.js --name speech-to-text

# Ensure application starts on system reboot
pm2 startup
sudo env PATH=$PATH:/usr/bin pm2 startup systemd -u ec2-user --hp /home/ec2-user
pm2 save
```

## Step 9: Set Up Nginx as Reverse Proxy (Optional but Recommended)

```bash
# Install Nginx
sudo yum install nginx -y   # For Amazon Linux
# OR
sudo apt install nginx -y   # For Ubuntu

# Configure Nginx
sudo nano /etc/nginx/conf.d/speech-to-text.conf
```

Add the following configuration:

```nginx
server {
    listen 80;
    server_name your-domain.com;  # Or your EC2 public IP

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

```bash
# Test Nginx configuration
sudo nginx -t

# Restart Nginx
sudo systemctl restart nginx
sudo systemctl enable nginx
```

## Step 10: Set Up Domain and SSL (Optional)

1. Register a domain or use an existing one
2. Point your domain to your EC2 instance's public IP
3. Install Certbot for SSL:

```bash
# For Amazon Linux 2
sudo amazon-linux-extras install epel -y
sudo yum install certbot python-certbot-nginx -y

# For Ubuntu
sudo apt install certbot python3-certbot-nginx -y

# Obtain SSL certificate
sudo certbot --nginx -d your-domain.com
```

## Troubleshooting

1. Check application logs:
   ```bash
   pm2 logs speech-to-text
   ```

2. Check Nginx logs:
   ```bash
   sudo tail -f /var/log/nginx/error.log
   sudo tail -f /var/log/nginx/access.log
   ```

3. Check if the application is running:
   ```bash
   pm2 status
   ```

4. Test S3 connectivity:
   ```bash
   aws s3 ls s3://your-bucket-name
   ```

## Security Considerations

1. Use IAM roles instead of hardcoded credentials
2. Restrict S3 bucket access to only what's needed
3. Configure security groups to limit access
4. Use HTTPS for all traffic
5. Regularly update your system and dependencies