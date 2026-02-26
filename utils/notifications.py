"""
Desktop notification system
"""
from plyer import notification
import platform
from datetime import datetime

class NotificationManager:
    def __init__(self, app_name="Email Task Manager"):
        self.app_name = app_name
        self.enabled = True
    
    def send_notification(self, title, message, timeout=10):
        """Send desktop notification"""
        if not self.enabled:
            return
        
        try:
            if platform.system() == 'Windows':
                # Windows notification
                try:
                    from win10toast import ToastNotifier
                    toaster = ToastNotifier()
                    toaster.show_toast(
                        title,
                        message,
                        duration=timeout,
                        threaded=True
                    )
                except ImportError:
                    # Fallback to plyer
                    notification.notify(
                        title=title,
                        message=message,
                        app_name=self.app_name,
                        timeout=timeout
                    )
            else:
                # Linux/Mac notification
                notification.notify(
                    title=title,
                    message=message,
                    app_name=self.app_name,
                    timeout=timeout
                )
        except Exception as e:
            print(f"Notification error: {e}")
    
    def notify_task_due(self, task):
        """Notify when task is due"""
        self.send_notification(
            "Task Due Reminder",
            f"Task '{task.title}' is due now!"
        )
    
    def notify_task_assigned(self, task, assignee):
        """Notify when task is assigned"""
        self.send_notification(
            "New Task Assigned",
            f"You have been assigned: '{task.title}'"
        )
    
    def notify_comment_added(self, task, commenter):
        """Notify when comment is added"""
        self.send_notification(
            "New Comment",
            f"{commenter} commented on '{task.title}'"
        )
    
    def notify_status_changed(self, task, new_status):
        """Notify when task status changes"""
        self.send_notification(
            "Task Status Changed",
            f"'{task.title}' is now {new_status}"
        )
