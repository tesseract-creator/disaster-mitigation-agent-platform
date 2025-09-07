import { minioClient } from "~/server/minio";
import { testDatabaseConnection, db } from "~/server/db";
import { env } from "~/server/env";

async function setup() {
  console.log("🚀 Starting application setup...");
  
  try {
    // Test database connection first
    console.log("🗄️  Testing database connection...");
    const dbConnected = await testDatabaseConnection();
    
    if (!dbConnected) {
      console.error("❌ Database connection failed!");
      
      // Check if we're using PostgreSQL or SQLite
      const databaseUrl = process.env.DATABASE_URL || "";
      
      if (databaseUrl.startsWith("postgresql://")) {
        console.error("💡 PostgreSQL connection failed. Make sure:");
        console.error("   - PostgreSQL is running and accessible");
        console.error("   - Database 'app' exists");
        console.error("   - User 'postgres' has access");
        console.error("   - If using Docker: docker-compose up -d postgres");
        console.error("   - Current URL:", databaseUrl);
      } else if (databaseUrl.includes(".db")) {
        console.error("💡 SQLite database issue. Make sure:");
        console.error("   - File path is accessible");
        console.error("   - Directory exists");
        console.error("   - Current URL:", databaseUrl);
      }
      
      // Don't throw error, continue with setup
      console.warn("⚠️  Continuing setup without database connection...");
    } else {
      // Test database schema
      console.log("📋 Checking database schema...");
      try {
        await db.user.count();
        console.log("✅ Database schema is accessible");
      } catch (error) {
        console.error("❌ Database schema error:", error);
        console.error("💡 Run database migrations:");
        console.error("   - npx prisma db push (for development)");
        console.error("   - npx prisma migrate deploy (for production)");
        console.warn("⚠️  Continuing setup without schema validation...");
      }
    }
    
    console.log("📦 Setting up MinIO buckets...");
    
    try {
      // Create images bucket if it doesn't exist
      const bucketExists = await minioClient.bucketExists('images');
      
      if (!bucketExists) {
        await minioClient.makeBucket('images');
        console.log("✅ Created 'images' bucket");
        
        // Set bucket policy to allow public read access
        const policy = {
          Version: "2012-10-17",
          Statement: [
            {
              Effect: "Allow",
              Principal: { AWS: ["*"] },
              Action: ["s3:GetObject"],
              Resource: ["arn:aws:s3:::images/*"]
            }
          ]
        };
        
        await minioClient.setBucketPolicy('images', JSON.stringify(policy));
        console.log("✅ Set public read policy for 'images' bucket");
      } else {
        console.log("ℹ️  'images' bucket already exists");
      }
      
      console.log("🎯 Testing MinIO connection...");
      const buckets = await minioClient.listBuckets();
      console.log(`✅ MinIO connected successfully. Found ${buckets.length} bucket(s)`);
    } catch (minioError) {
      console.error("❌ MinIO setup error:", minioError);
      console.error("💡 Make sure MinIO is running:");
      console.error("   - If using Docker: docker-compose up -d minio");
      console.error("   - Check MINIO_BASE_URL:", env.MINIO_BASE_URL || "http://localhost:9000");
      console.warn("⚠️  Continuing setup without MinIO...");
    }
    
    // Test environment variables
    console.log("🔧 Checking environment variables...");
    if (!env.ADMIN_PASSWORD) {
      console.error("❌ ADMIN_PASSWORD environment variable is not set");
      throw new Error("Missing required environment variable: ADMIN_PASSWORD");
    }
    console.log("✅ Required environment variables are set");
    
  } catch (error) {
    console.error("❌ Setup error:", error);
    throw error;
  }
  
  console.log("✅ Application setup completed!");
}

setup()
  .then(() => {
    console.log("✅ setup.ts completed successfully");
    process.exit(0);
  })
  .catch((error) => {
    console.error("❌ Setup failed:", error);
    process.exit(1);
  });
