import nodemailer from 'nodemailer';
import prisma from '../lib/prisma.js';

class EmailService {
  constructor() {
    this.transporter = null;
    this.initialized = false;
  }

  initialize() {
    if (this.initialized) return;

    const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;

    if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
      console.log('Email service not configured. Set SMTP_HOST, SMTP_USER, SMTP_PASS in .env');
      return;
    }

    this.transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: parseInt(SMTP_PORT) || 587,
      secure: parseInt(SMTP_PORT) === 465,
      auth: {
        user: SMTP_USER,
        pass: SMTP_PASS
      }
    });

    this.fromAddress = SMTP_FROM || SMTP_USER;
    this.initialized = true;
    console.log('Email service initialized');
  }

  async sendEmail(to, subject, html) {
    if (!this.transporter) {
      console.log('Email service not configured, skipping email');
      return false;
    }

    try {
      await this.transporter.sendMail({
        from: this.fromAddress,
        to,
        subject,
        html
      });
      console.log(`Email sent to ${to}: ${subject}`);
      return true;
    } catch (error) {
      console.error('Email send error:', error);
      return false;
    }
  }

  // OTP verification email
  async sendOtpEmail(to, userName, code) {
    const subject = 'ABC Görev Yöneticisi - Giriş Doğrulama Kodu';
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #3B82F6;">Giriş Doğrulama Kodu</h2>
        <p>Merhaba ${userName},</p>
        <p>ABC Görev Yöneticisi hesabınıza giriş yapmak için aşağıdaki doğrulama kodunu kullanın:</p>

        <div style="background: #f3f4f6; padding: 24px; border-radius: 8px; margin: 24px 0; text-align: center;">
          <span style="font-size: 36px; font-weight: bold; letter-spacing: 8px; color: #1f2937;">${code}</span>
        </div>

        <p style="color: #dc2626; font-size: 14px; font-weight: bold;">
          Bu kod 5 dakika içinde geçerliliğini yitirecektir.
        </p>

        <p style="color: #6b7280; font-size: 14px;">
          Eğer bu giriş denemesini siz yapmadıysanız, bu e-postayı görmezden gelebilirsiniz.
        </p>

        <p style="color: #6b7280; font-size: 12px; margin-top: 24px; border-top: 1px solid #e5e7eb; padding-top: 16px;">
          Bu e-posta otomatik olarak gönderilmiştir. Lütfen yanıtlamayın.
        </p>
      </div>
    `;

    return this.sendEmail(to, subject, html);
  }

  // Task assignment notification
  async sendTaskAssignedEmail(task, assignee, assigner) {
    const subject = `Yeni Görev Atandı: ${task.title}`;
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #3B82F6;">Yeni Görev Atandı</h2>
        <p>Merhaba ${assignee.fullName || assignee.username},</p>
        <p><strong>${assigner.fullName || assigner.username}</strong> size yeni bir görev atadı:</p>

        <div style="background: #f3f4f6; padding: 16px; border-radius: 8px; margin: 16px 0;">
          <h3 style="margin: 0 0 8px 0; color: #1f2937;">${task.title}</h3>
          ${task.description ? `<p style="margin: 0 0 8px 0; color: #6b7280;">${task.description}</p>` : ''}
          <p style="margin: 0; font-size: 14px;">
            <span style="background: ${task.priority === 'high' ? '#fee2e2' : task.priority === 'medium' ? '#fef3c7' : '#dcfce7'};
                   color: ${task.priority === 'high' ? '#dc2626' : task.priority === 'medium' ? '#d97706' : '#16a34a'};
                   padding: 2px 8px; border-radius: 12px;">
              ${task.priority === 'high' ? 'Yüksek' : task.priority === 'medium' ? 'Orta' : 'Düşük'} Öncelik
            </span>
            ${task.dueDate ? `<span style="margin-left: 12px;">Bitiş: ${new Date(task.dueDate).toLocaleDateString('tr-TR')}</span>` : ''}
          </p>
        </div>

        <p style="color: #6b7280; font-size: 14px;">
          Bu e-posta otomatik olarak gönderilmiştir.
        </p>
      </div>
    `;

    return this.sendEmail(assignee.email, subject, html);
  }

  // Deadline reminder
  async sendDeadlineReminderEmail(task, user, hoursRemaining) {
    const urgency = hoursRemaining <= 24 ? 'Acil' : 'Yaklaşan';
    const subject = `${urgency} Deadline: ${task.title}`;
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: ${hoursRemaining <= 24 ? '#dc2626' : '#f59e0b'};">${urgency} Deadline Hatırlatması</h2>
        <p>Merhaba ${user.fullName || user.username},</p>
        <p>Aşağıdaki görevin bitiş tarihi yaklaşıyor:</p>

        <div style="background: #f3f4f6; padding: 16px; border-radius: 8px; margin: 16px 0; border-left: 4px solid ${hoursRemaining <= 24 ? '#dc2626' : '#f59e0b'};">
          <h3 style="margin: 0 0 8px 0; color: #1f2937;">${task.title}</h3>
          <p style="margin: 0; font-size: 14px; color: #6b7280;">
            <strong>Bitiş:</strong> ${new Date(task.dueDate).toLocaleString('tr-TR')}
          </p>
          <p style="margin: 8px 0 0 0; font-size: 14px; color: ${hoursRemaining <= 24 ? '#dc2626' : '#f59e0b'}; font-weight: bold;">
            ${hoursRemaining <= 1 ? 'Son 1 saat!' : hoursRemaining <= 24 ? `Son ${Math.round(hoursRemaining)} saat!` : `${Math.round(hoursRemaining / 24)} gün kaldı`}
          </p>
        </div>

        <p style="color: #6b7280; font-size: 14px;">
          Bu e-posta otomatik olarak gönderilmiştir.
        </p>
      </div>
    `;

    return this.sendEmail(user.email, subject, html);
  }

  // Task completed notification
  async sendTaskCompletedEmail(task, owner, completedBy) {
    const subject = `Görev Tamamlandı: ${task.title}`;
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #16a34a;">Görev Tamamlandı</h2>
        <p>Merhaba ${owner.fullName || owner.username},</p>
        <p><strong>${completedBy.fullName || completedBy.username}</strong> bir görevi tamamladı:</p>

        <div style="background: #dcfce7; padding: 16px; border-radius: 8px; margin: 16px 0;">
          <h3 style="margin: 0 0 8px 0; color: #1f2937;">${task.title}</h3>
          <p style="margin: 0; font-size: 14px; color: #16a34a;">
            ✓ Tamamlandı - ${new Date().toLocaleString('tr-TR')}
          </p>
        </div>

        <p style="color: #6b7280; font-size: 14px;">
          Bu e-posta otomatik olarak gönderilmiştir.
        </p>
      </div>
    `;

    return this.sendEmail(owner.email, subject, html);
  }

  // Comment mention notification
  async sendMentionEmail(task, mentionedUser, commenter, comment) {
    const subject = `Bir yorumda bahsedildiniz: ${task.title}`;
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #3B82F6;">Bir Yorumda Bahsedildiniz</h2>
        <p>Merhaba ${mentionedUser.fullName || mentionedUser.username},</p>
        <p><strong>${commenter.fullName || commenter.username}</strong> sizi bir yorumda bahsetti:</p>

        <div style="background: #f3f4f6; padding: 16px; border-radius: 8px; margin: 16px 0;">
          <p style="margin: 0 0 8px 0; font-size: 12px; color: #6b7280;">Görev: ${task.title}</p>
          <p style="margin: 0; color: #1f2937;">"${comment}"</p>
        </div>

        <p style="color: #6b7280; font-size: 14px;">
          Bu e-posta otomatik olarak gönderilmiştir.
        </p>
      </div>
    `;

    return this.sendEmail(mentionedUser.email, subject, html);
  }

  // Password reset email
  async sendPasswordResetEmail(to, userName, token) {
    const resetUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/reset-password?token=${token}`;
    const subject = 'ABC Görev Yöneticisi - Şifre Sıfırlama';
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #3B82F6;">Şifre Sıfırlama</h2>
        <p>Merhaba ${userName},</p>
        <p>Şifrenizi sıfırlamak için aşağıdaki butona tıklayın:</p>

        <div style="text-align: center; margin: 32px 0;">
          <a href="${resetUrl}"
             style="background: #3B82F6; color: white; padding: 12px 32px; border-radius: 8px;
                    text-decoration: none; font-weight: bold; display: inline-block;">
            Şifremi Sıfırla
          </a>
        </div>

        <p style="color: #dc2626; font-size: 14px; font-weight: bold;">
          Bu bağlantı 1 saat içinde geçerliliğini yitirecektir.
        </p>

        <p style="color: #6b7280; font-size: 14px;">
          Eğer şifre sıfırlama talebinde bulunmadıysanız bu e-postayı görmezden gelebilirsiniz.
        </p>

        <p style="color: #6b7280; font-size: 12px; margin-top: 24px; border-top: 1px solid #e5e7eb; padding-top: 16px;">
          Bu e-posta otomatik olarak gönderilmiştir. Lütfen yanıtlamayın.
        </p>
      </div>
    `;

    return this.sendEmail(to, subject, html);
  }

  // Check and send deadline reminders
  async checkDeadlineReminders() {
    if (!this.transporter) return;

    try {
      const now = new Date();
      const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      const in48Hours = new Date(now.getTime() + 48 * 60 * 60 * 1000);

      // Find tasks with upcoming deadlines
      const upcomingTasks = await prisma.task.findMany({
        where: {
          status: { not: 'completed' },
          dueDate: {
            gte: now,
            lte: in48Hours
          }
        },
        include: {
          assignee: true
        }
      });

      for (const task of upcomingTasks) {
        if (!task.assignee?.email) continue;

        const hoursRemaining = (new Date(task.dueDate) - now) / (1000 * 60 * 60);

        // Check if we already sent a reminder recently
        const recentReminder = await prisma.notification.findFirst({
          where: {
            taskId: task.id,
            type: 'deadline_email',
            createdAt: { gte: new Date(now.getTime() - 12 * 60 * 60 * 1000) }
          }
        });

        if (recentReminder) continue;

        // Send email
        const sent = await this.sendDeadlineReminderEmail(task, task.assignee, hoursRemaining);

        if (sent) {
          // Log that we sent the reminder
          await prisma.notification.create({
            data: {
              userId: task.assignee.id,
              taskId: task.id,
              type: 'deadline_email',
              message: `Deadline hatırlatması gönderildi: ${task.title}`
            }
          });
        }
      }
    } catch (error) {
      console.error('Deadline reminder check error:', error);
    }
  }
}

export const emailService = new EmailService();
export default emailService;
