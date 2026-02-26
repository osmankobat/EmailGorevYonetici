# 🏢 Enterprise Task Manager - Complete Guide

## 🌟 Overview

Enterprise-grade task management system with Gmail integration, AI-powered analysis, multi-user support, REST API, and advanced features for modern teams.

## ✨ Enterprise Features

### 👥 User Management
- **Multi-user Support** - Teams, departments, organizations
- **Role-Based Access Control** - Admin, Manager, User, Viewer roles
- **Authentication** - JWT-based secure authentication
- **User Profiles** - Complete user information management

### 📋 Advanced Task Management
- **Task Hierarchy** - Parent-child task relationships
- **Multiple Status** - Backlog, Todo, In Progress, In Review, Blocked, Completed, Cancelled
- **Priority Levels** - Critical, High, Medium, Low
- **Progress Tracking** - Percentage-based progress
- **Time Estimation** - Estimated vs actual hours
- **Tags & Categories** - Flexible organization

### 📁 Project Management
- **Project Organization** - Group tasks by projects
- **Project Tracking** - Budget, timeline, status
- **Team Assignment** - Assign teams to projects

### 💬 Collaboration
- **Comments System** - Internal and public comments
- **Activity Logs** - Complete audit trail
- **Notifications** - Desktop and email notifications
- **Real-time Updates** - WebSocket support (coming soon)

### 📊 Analytics & Reporting
- **Dashboard** - Visual KPIs and metrics
- **Statistics** - Comprehensive task statistics
- **Charts** - Interactive Plotly visualizations
- **Performance Metrics** - Completion rates, time tracking

### 📤 Export & Import
- **Excel Export** - Formatted XLSX files
- **PDF Reports** - Professional reports
- **CSV Export** - Data portability
- **JSON Export** - API-friendly format
- **Import** - Bulk import from various formats

### 🤖 AI Integration
- **Smart Analysis** - Email to task conversion
- **Priority Detection** - Automatic priority assignment
- **Due Date Extraction** - Natural language date parsing
- **Task Suggestions** - AI-powered recommendations

### 🔔 Notification System
- **Desktop Notifications** - Cross-platform support
- **Email Alerts** - SMTP integration
- **Custom Rules** - Configurable notification triggers
- **Reminder System** - Automatic reminders

### 🔒 Security
- **Password Hashing** - Bcrypt encryption
- **JWT Tokens** - Secure session management
- **Role Permissions** - Granular access control
- **API Security** - Bearer token authentication

### 🌐 REST API
- **Complete API** - Full CRUD operations
- **Documentation** - Comprehensive API docs
- **Authentication** - JWT-based auth
- **Webhooks** - Event notifications

## 📦 Installation

### Prerequisites
- Python 3.8+
- pip
- Virtual environment (recommended)

### Quick Start

```bash
# Clone or navigate to project
cd email-task-manager

# Install enterprise dependencies
pip install -r requirements-enterprise.txt

# Setup environment
copy .env.enterprise .env
# Edit .env with your settings

# Run database migrations
python -c "from models.database_enterprise import DatabaseManager; DatabaseManager()"

# Start Streamlit app
streamlit run app_enterprise.py

# Start API server (optional)
cd api
uvicorn main:app --reload --port 8000
```

## 🚀 Quick Start Guide

### 1. First Login

**Option A: Demo Login**
- Click "Demo Login" button
- Username: `demo`
- Password: `demo123`
- Full admin access

**Option B: Create Account**
- Click "Register" tab
- Fill in details
- Login with credentials

### 2. Create Your First Task

```
1. Click "➕ New Task"
2. Fill in details:
   - Title: Required
   - Description: Optional
   - Priority: Critical/High/Medium/Low
   - Due Date: Optional
   - Assign to: Optional
3. Click "Create"
```

### 3. Manage Tasks

- **Filter**: By status, priority, assignee
- **Sort**: By date, priority, status
- **Update**: Change status, progress
- **Comment**: Add notes and discussions
- **Export**: Download reports

### 4. View Analytics

- **Dashboard**: Overview of all tasks
- **Charts**: Visual representations
- **Metrics**: KPIs and statistics
- **Activity**: Recent changes

## 🏗️ Project Structure

```
email-task-manager/
├── models/
│   ├── database.py              # Basic models
│   └── database_enterprise.py   # Enterprise models ⭐
├── utils/
│   ├── gmail_client.py          # Gmail integration
│   ├── ai_analyzer.py           # AI analysis
│   ├── auth.py                  # Authentication ⭐
│   ├── notifications.py         # Notification system ⭐
│   └── export_manager.py        # Export/Import ⭐
├── api/
│   └── main.py                  # REST API ⭐
├── app.py                       # Basic Streamlit app
├── app_enterprise.py            # Enterprise app ⭐
├── demo.py                      # Demo data generator
├── requirements.txt             # Basic requirements
├── requirements-enterprise.txt  # Enterprise requirements ⭐
├── .env.enterprise              # Enterprise config ⭐
├── API_DOCS.md                  # API documentation ⭐
└── README_ENTERPRISE.md         # This file ⭐
```

## ⚙️ Configuration

Edit `.env` file for configuration:

```env
# Application
APP_NAME=Enterprise Task Manager
DEBUG=False

# Security
JWT_SECRET_KEY=your-secret-key-here

# Database
DATABASE_URL=sqlite:///data/tasks_enterprise.db

# AI
OPENAI_API_KEY=your-openai-key

# Notifications
ENABLE_DESKTOP_NOTIFICATIONS=true
ENABLE_EMAIL_NOTIFICATIONS=true

# API
API_PORT=8000
```

## 🎯 Key Features Usage

### User Roles

#### Admin
- Full system access
- User management
- System configuration
- All project access

#### Manager
- Department/team management
- Project oversight
- Task approval
- Team reports

#### User
- Own tasks management
- Comment on assigned tasks
- View team tasks
- Update progress

#### Viewer
- Read-only access
- View dashboards
- Export reports

### Task Workflow

```
Backlog → Todo → In Progress → In Review → Completed
                      ↓
                   Blocked
                      ↓
                  Cancelled
```

### API Usage

```bash
# Get token
TOKEN=$(curl -X POST http://localhost:8000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"demo","password":"demo123"}' | jq -r '.access_token')

# Get tasks
curl -H "Authorization: Bearer $TOKEN" \
  http://localhost:8000/api/tasks

# Create task
curl -X POST http://localhost:8000/api/tasks \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"New task","priority":"high"}'
```

## 📊 Dashboard Features

### KPI Cards
- Total tasks
- Pending tasks
- In-progress tasks
- Completed tasks
- Overdue tasks

### Charts
- **Status Distribution** - Pie chart
- **Priority Breakdown** - Bar chart
- **Completion Rate** - Gauge
- **Time Series** - Line chart (coming soon)
- **Burndown** - Sprint progress (coming soon)

### Filters
- Status filter
- Priority filter
- Assignee filter
- Date range filter
- Project filter

## 🔧 Advanced Features

### Custom Fields
Add custom fields to tasks:
```python
task.custom_fields = {
    "client": "ABC Corp",
    "budget": 10000,
    "billable": true
}
```

### Webhooks
Configure webhooks for events:
```python
webhook_url = "https://your-server.com/webhook"
events = ["task.created", "task.updated", "task.completed"]
```

### Email Integration
Configure SMTP for email notifications:
```env
SMTP_SERVER=smtp.gmail.com
SMTP_PORT=587
SMTP_USERNAME=your-email@gmail.com
SMTP_PASSWORD=your-app-password
```

### Calendar Integration
Sync with Google Calendar (coming soon):
```python
calendar_sync = CalendarSync(credentials)
calendar_sync.sync_tasks()
```

## 🧪 Testing

```bash
# Run tests
pytest

# Run with coverage
pytest --cov=models --cov=utils --cov=api

# Run specific test
pytest tests/test_tasks.py
```

## 📈 Performance

### Optimization Tips
1. **Database** - Use PostgreSQL for production
2. **Caching** - Enable Redis caching
3. **API** - Use pagination for large datasets
4. **Images** - Optimize file uploads
5. **Sessions** - Use server-side session storage

### Scaling
- **Horizontal**: Multiple API instances
- **Database**: Read replicas
- **Cache**: Redis cluster
- **Queue**: Celery for async tasks

## 🔐 Security Best Practices

1. **Change default secrets** in `.env`
2. **Use HTTPS** in production
3. **Regular backups** of database
4. **Update dependencies** regularly
5. **Implement rate limiting**
6. **Enable 2FA** (coming soon)
7. **Audit logs** monitoring

## 🐛 Troubleshooting

### Common Issues

**Import Errors**
```bash
pip install -r requirements-enterprise.txt
```

**Database Errors**
```bash
python -c "from models.database_enterprise import DatabaseManager; DatabaseManager()"
```

**Port Already in Use**
```bash
# Streamlit
streamlit run app_enterprise.py --server.port 8502

# API
uvicorn api.main:app --port 8001
```

**Authentication Issues**
- Clear browser cache
- Regenerate JWT secret
- Check token expiration

## 📚 API Documentation

See [API_DOCS.md](API_DOCS.md) for complete API reference.

Quick links:
- Authentication: `/api/auth/login`
- Tasks: `/api/tasks`
- Comments: `/api/tasks/{id}/comments`
- Statistics: `/api/statistics`

## 🤝 Contributing

1. Fork the repository
2. Create feature branch
3. Make changes
4. Write tests
5. Submit pull request

## 📄 License

MIT License - See LICENSE file

## 🆘 Support

- **Documentation**: See README files
- **API Docs**: API_DOCS.md
- **Issues**: GitHub Issues
- **Email**: support@taskmanager.com

## 🎓 Training

### Video Tutorials
- Getting Started (coming soon)
- User Management (coming soon)
- API Integration (coming soon)
- Advanced Features (coming soon)

### Documentation
- User Guide
- Admin Guide
- Developer Guide
- API Reference

## 🗺️ Roadmap

### Version 2.1 (Next)
- [ ] Calendar integration
- [ ] Mobile app
- [ ] Real-time collaboration
- [ ] Advanced reporting
- [ ] Custom workflows

### Version 2.2
- [ ] Time tracking
- [ ] Billing integration
- [ ] Resource management
- [ ] Gantt charts
- [ ] Kanban board

### Version 3.0
- [ ] AI assistant
- [ ] Voice commands
- [ ] Mobile apps (iOS/Android)
- [ ] Desktop apps
- [ ] Plugin system

## 💡 Tips & Tricks

1. **Keyboard Shortcuts** (coming soon)
   - `N`: New task
   - `S`: Search
   - `/`: Focus search
   
2. **Bulk Operations**
   - Select multiple tasks
   - Batch update status
   - Mass assignment

3. **Templates**
   - Create task templates
   - Reuse common workflows
   - Quick task creation

4. **Integrations**
   - Slack notifications
   - Teams integration
   - JIRA sync

## 🌍 Localization

Currently supported languages:
- English (en)
- Turkish (tr) - Partial

Add more languages in `locales/` directory.

---

**Built with ❤️ for modern teams**

Version: 2.0.0 Enterprise Edition
