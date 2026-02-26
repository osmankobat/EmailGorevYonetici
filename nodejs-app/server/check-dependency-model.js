import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function checkTaskDependencyModel() {
  try {
    console.log('Checking TaskDependency model...');
    
    // Try to query the TaskDependency table
    const dependencies = await prisma.taskDependency.findMany({
      take: 1
    });
    
    console.log('✅ TaskDependency model is accessible');
    console.log('Sample query result:', dependencies);
    
    // Check if the model has the expected fields
    const modelFields = Object.keys(prisma.taskDependency.fields || {});
    console.log('Model fields:', modelFields);
    
  } catch (error) {
    console.error('❌ Error accessing TaskDependency model:', error.message);
    
    if (error.message.includes('does not exist')) {
      console.log('\n⚠️  The TaskDependency table does not exist in the database.');
      console.log('Please run: npm run db:push');
    }
  } finally {
    await prisma.$disconnect();
  }
}

checkTaskDependencyModel();
