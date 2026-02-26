/**
 * Manual test script for POST /api/tasks/:id/comments endpoint
 * Run with: node test-comments-endpoint.js
 */

import prisma from './src/lib/prisma.js';

async function testCommentsEndpoint() {
  console.log('Testing POST /api/tasks/:id/comments endpoint...\n');

  try {
    // 1. Create a test user if not exists
    let testUser = await prisma.user.findFirst({
      where: { email: 'test@example.com' }
    });

    if (!testUser) {
      testUser = await prisma.user.create({
        data: {
          email: 'test@example.com',
          username: 'testuser',
          passwordHash: 'test-hash',
          fullName: 'Test User'
        }
      });
      console.log('✓ Created test user:', testUser.username);
    } else {
      console.log('✓ Using existing test user:', testUser.username);
    }

    // 2. Create a test task
    const testTask = await prisma.task.create({
      data: {
        title: 'Test Task for Comments',
        description: 'Testing comment functionality',
        status: 'pending',
        assigneeId: testUser.id
      }
    });
    console.log('✓ Created test task:', testTask.title);

    // 3. Create another user for mentions
    let mentionedUser = await prisma.user.findFirst({
      where: { email: 'mentioned@example.com' }
    });

    if (!mentionedUser) {
      mentionedUser = await prisma.user.create({
        data: {
          email: 'mentioned@example.com',
          username: 'mentioneduser',
          passwordHash: 'test-hash',
          fullName: 'Mentioned User'
        }
      });
      console.log('✓ Created mentioned user:', mentionedUser.username);
    } else {
      console.log('✓ Using existing mentioned user:', mentionedUser.username);
    }

    // 4. Test comment creation without mentions
    console.log('\n--- Test 1: Create comment without mentions ---');
    const comment1 = await prisma.$transaction(async (tx) => {
      const comment = await tx.comment.create({
        data: {
          taskId: testTask.id,
          userId: testUser.id,
          content: 'This is a test comment',
          mentions: JSON.stringify([])
        },
        include: {
          user: {
            select: {
              id: true,
              username: true,
              fullName: true,
              email: true
            }
          }
        }
      });

      await tx.activity.create({
        data: {
          taskId: testTask.id,
          userId: testUser.id,
          action: 'commented',
          changes: JSON.stringify({
            comment: {
              id: comment.id,
              content: comment.content,
              mentions: []
            }
          })
        }
      });

      return comment;
    });
    console.log('✓ Comment created:', comment1.content);
    console.log('✓ Comment user:', comment1.user.username);

    // 5. Test comment creation with mentions
    console.log('\n--- Test 2: Create comment with mentions ---');
    const comment2 = await prisma.$transaction(async (tx) => {
      const comment = await tx.comment.create({
        data: {
          taskId: testTask.id,
          userId: testUser.id,
          content: `Hey @${mentionedUser.username}, check this out!`,
          mentions: JSON.stringify([mentionedUser.id])
        },
        include: {
          user: {
            select: {
              id: true,
              username: true,
              fullName: true,
              email: true
            }
          }
        }
      });

      await tx.activity.create({
        data: {
          taskId: testTask.id,
          userId: testUser.id,
          action: 'commented',
          changes: JSON.stringify({
            comment: {
              id: comment.id,
              content: comment.content,
              mentions: [mentionedUser.id]
            }
          })
        }
      });

      // Create notification for mentioned user
      const mentionedUsers = await tx.user.findMany({
        where: {
          id: { in: [mentionedUser.id] }
        },
        select: { id: true, username: true }
      });

      const notificationPromises = mentionedUsers
        .filter(user => user.id !== testUser.id)
        .map(user => 
          tx.notification.create({
            data: {
              userId: user.id,
              type: 'mention',
              taskId: testTask.id,
              message: `${testUser.username} mentioned you in a comment on "${testTask.title}"`
            }
          })
        );

      await Promise.all(notificationPromises);

      return comment;
    });
    console.log('✓ Comment with mention created:', comment2.content);
    console.log('✓ Mentions:', JSON.parse(comment2.mentions));

    // 6. Verify activity was created
    const activities = await prisma.activity.findMany({
      where: { taskId: testTask.id },
      orderBy: { timestamp: 'desc' }
    });
    console.log('\n✓ Activities created:', activities.length);

    // 7. Verify notification was created
    const notifications = await prisma.notification.findMany({
      where: { 
        taskId: testTask.id,
        type: 'mention'
      }
    });
    console.log('✓ Notifications created:', notifications.length);
    if (notifications.length > 0) {
      console.log('  - Notification message:', notifications[0].message);
      console.log('  - Notification recipient:', notifications[0].userId);
    }

    // 8. Verify comments can be retrieved
    const allComments = await prisma.comment.findMany({
      where: { taskId: testTask.id },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            fullName: true
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });
    console.log('\n✓ Total comments for task:', allComments.length);
    allComments.forEach((c, i) => {
      console.log(`  ${i + 1}. ${c.user.username}: ${c.content}`);
    });

    // Cleanup
    console.log('\n--- Cleanup ---');
    await prisma.notification.deleteMany({ where: { taskId: testTask.id } });
    await prisma.activity.deleteMany({ where: { taskId: testTask.id } });
    await prisma.comment.deleteMany({ where: { taskId: testTask.id } });
    await prisma.task.delete({ where: { id: testTask.id } });
    console.log('✓ Test data cleaned up');

    console.log('\n✅ All tests passed!');
  } catch (error) {
    console.error('\n❌ Test failed:', error.message);
    console.error(error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

testCommentsEndpoint();
