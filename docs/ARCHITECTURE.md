# 🏗️ Email Task Manager - Architecture Documentation

> **Version:** 2.0.0  
> **Last Updated:** 2024  
> **Author:** Enterprise Development Team

## Table of Contents

1. [Overview](#overview)
2. [System Architecture](#system-architecture)
3. [Component Architecture](#component-architecture)
4. [Data Architecture](#data-architecture)
5. [API Architecture](#api-architecture)
6. [Security Architecture](#security-architecture)
7. [Deployment Architecture](#deployment-architecture)
8. [Design Patterns](#design-patterns)
9. [Technology Stack](#technology-stack)
10. [Performance Considerations](#performance-considerations)

---

## Overview

Email Task Manager is an enterprise-grade application designed to automatically extract actionable tasks from emails using AI analysis. The system integrates with Gmail, supports multiple AI providers (OpenAI, Google Gemini), and provides a comprehensive task management interface.

### Key Architectural Principles

- **Separation of Concerns**: Clear boundaries between layers (UI, API, Services, Data)
- **Dependency Injection**: Loose coupling through dependency injection
- **Configuration-Driven**: Environment-based configuration management
- **Security-First**: Authentication, authorization, and data protection at every layer
- **Scalability**: Designed for horizontal scaling
- **Observability**: Comprehensive logging, monitoring, and tracing

---

## System Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           PRESENTATION LAYER                                 │
├─────────────────────────────────┬───────────────────────────────────────────┤
│      Streamlit Web UI           │           REST API (FastAPI)              │
│      (Port 8501)                │           (Port 8000)                     │
└─────────────────────────────────┴───────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                             SERVICE LAYER                                    │
├───────────────┬───────────────┬───────────────┬───────────────┬─────────────┤
│ TaskService   │ EmailService  │ AIService     │ AuthService   │ Export      │
│               │               │               │               │ Service     │
└───────────────┴───────────────┴───────────────┴───────────────┴─────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                           INTEGRATION LAYER                                  │
├───────────────┬───────────────┬───────────────┬───────────────┬─────────────┤
│ Gmail API     │ OpenAI API    │ Gemini API    │ Google Chat   │ Webhooks    │
│ Client        │ Client        │ Client        │ Client        │             │
└───────────────┴───────────────┴───────────────┴───────────────┴─────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                             DATA LAYER                                       │
├───────────────────────────────────┬─────────────────────────────────────────┤
│      SQLAlchemy ORM               │           Redis Cache                   │
│      (PostgreSQL/SQLite)          │           (Sessions/Rate Limiting)      │
└───────────────────────────────────┴─────────────────────────────────────────┘
```

### High-Level Request Flow

```
User Request → Nginx (Reverse Proxy) → Streamlit/FastAPI
                                              │
                                              ▼
                                        Middleware Stack
                                     (Auth, Logging, Rate Limit)
                                              │
                                              ▼
                                        Service Layer
                                              │
                                              ▼
                                    Data Access / External APIs
                                              │
                                              ▼
                                        Response
```

---

## Component Architecture

### 1. Presentation Layer

#### Streamlit Web UI (`app.py`)
- **Purpose**: Primary user interface for task management
- **Features**:
  - Dashboard with statistics and charts
  - Task CRUD operations
  - Email synchronization controls
  - User profile management
  - Pomodoro timer integration

#### FastAPI REST API (`src/api/`)
- **Purpose**: Programmatic access to system functionality
- **Components**:
  - `routes.py`: API endpoint definitions
  - `dependencies.py`: Dependency injection
  - `middleware.py`: Request/response processing

### 2. Service Layer (`src/services/`)

| Service | Responsibility |
|---------|----------------|
| `TaskService` | Task CRUD, status management, statistics |
| `EmailService` | Gmail integration, email fetching/parsing |
| `AIService` | Multi-provider AI analysis |
| `AuthService` | Authentication, JWT management |
| `NotificationService` | Multi-channel notifications |
| `ExportService` | Report generation (PDF, Excel, CSV) |

### 3. Core Layer (`src/core/`)

- **`exceptions.py`**: Custom exception hierarchy
- **`logging_config.py`**: Centralized logging configuration
- **`security.py`**: Security utilities (planned)

### 4. Configuration Layer (`config/`)

- **`settings.py`**: Pydantic-based configuration management
- Environment-specific settings (development, staging, production)
- Secret management via environment variables

---

## Data Architecture

### Database Schema

```
┌──────────────────┐     ┌──────────────────┐     ┌──────────────────┐
│      users       │     │      tasks       │     │    task_notes    │
├──────────────────┤     ├──────────────────┤     ├──────────────────┤
│ id (PK)          │◄────│ created_by (FK)  │     │ id (PK)          │
│ username         │     │ assignee_id (FK) │────►│ task_id (FK)     │
│ email            │     │ id (PK)          │     │ author_id (FK)   │
│ password_hash    │     │ title            │     │ content          │
│ role             │     │ description      │     │ created_at       │
│ is_active        │     │ status           │     └──────────────────┘
│ created_at       │     │ priority         │
└──────────────────┘     │ due_date         │     ┌──────────────────┐
                         │ category         │     │  task_history    │
                         │ email_id         │     ├──────────────────┤
                         │ progress         │◄────│ task_id (FK)     │
                         │ created_at       │     │ changed_by (FK)  │
                         └──────────────────┘     │ field_name       │
                                                  │ old_value        │
┌──────────────────┐     ┌──────────────────┐     │ new_value        │
│    subtasks      │     │ task_attachments │     │ changed_at       │
├──────────────────┤     ├──────────────────┤     └──────────────────┘
│ id (PK)          │     │ id (PK)          │
│ task_id (FK)     │     │ task_id (FK)     │
│ title            │     │ filename         │
│ is_completed     │     │ file_path        │
│ created_at       │     │ mime_type        │
└──────────────────┘     │ size             │
                         │ uploaded_at      │
                         └──────────────────┘
```

### Data Flow

```
Email Inbox ──► Email Service ──► AI Analysis ──► Task Creation ──► Database
                     │                  │
                     ▼                  ▼
              Gmail API           OpenAI/Gemini
```

---

## API Architecture

### REST API Design

```
/api/v1/
├── /auth/
│   ├── POST   /register      # User registration
│   ├── POST   /login         # Authentication
│   ├── POST   /refresh       # Token refresh
│   └── POST   /logout        # Logout
│
├── /tasks/
│   ├── GET    /              # List tasks (paginated)
│   ├── POST   /              # Create task
│   ├── GET    /{id}          # Get task
│   ├── PATCH  /{id}          # Update task
│   ├── DELETE /{id}          # Delete task
│   ├── GET    /{id}/notes    # Get task notes
│   ├── POST   /{id}/notes    # Add note
│   ├── GET    /{id}/subtasks # Get subtasks
│   └── POST   /{id}/subtasks # Add subtask
│
├── /email/
│   ├── POST   /sync          # Sync emails
│   ├── GET    /status        # Connection status
│   └── POST   /connect       # Connect Gmail
│
├── /statistics/
│   ├── GET    /overview      # Task statistics
│   └── GET    /productivity  # Productivity metrics
│
├── /users/
│   ├── GET    /me            # Current user
│   └── PATCH  /me            # Update profile
│
└── /health/
    ├── GET    /              # Health check
    └── GET    /ready         # Readiness check
```

### API Response Format

```json
{
  "success": true,
  "data": { ... },
  "meta": {
    "page": 1,
    "page_size": 20,
    "total": 100,
    "total_pages": 5
  },
  "error": null
}
```

### Error Response Format

```json
{
  "success": false,
  "data": null,
  "error": {
    "code": "TASK_002",
    "message": "Task not found",
    "details": {
      "task_id": 123
    }
  }
}
```

---

## Security Architecture

### Authentication Flow

```
┌──────────┐     ┌──────────┐     ┌──────────┐     ┌──────────┐
│  Client  │────►│   API    │────►│   Auth   │────►│ Database │
│          │     │ Gateway  │     │ Service  │     │          │
└──────────┘     └──────────┘     └──────────┘     └──────────┘
     │                │                │
     │  1. Login      │                │
     │  Request       │                │
     ├───────────────►│                │
     │                │  2. Validate   │
     │                ├───────────────►│
     │                │                │  3. Check
     │                │                │  Credentials
     │                │                ├──────────────►
     │                │  4. User Data  │◄──────────────┤
     │                │◄───────────────┤
     │  5. JWT Token  │                │
     │◄───────────────┤                │
```

### Security Layers

1. **Transport Security**: HTTPS/TLS encryption
2. **Authentication**: JWT-based token authentication
3. **Authorization**: Role-based access control (RBAC)
4. **Input Validation**: Pydantic schemas for all inputs
5. **Rate Limiting**: Per-user and global rate limits
6. **Security Headers**: CORS, CSP, X-Frame-Options, etc.

### Role Hierarchy

```
SuperAdmin (5)
    │
    └── Admin (4)
          │
          └── Manager (3)
                │
                └── User (2)
                      │
                      └── Viewer (1)
```

---

## Deployment Architecture

### Docker Deployment

```
┌─────────────────────────────────────────────────────────────┐
│                      Docker Network                          │
├─────────────────────────────────────────────────────────────┤
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐    │
│  │  Nginx   │  │   App    │  │   API    │  │ Postgres │    │
│  │ (Proxy)  │──│(Streamlit│──│ (FastAPI)│──│          │    │
│  │  :80/443 │  │  :8501)  │  │  :8000)  │  │  :5432)  │    │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘    │
│                                                              │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐                  │
│  │  Redis   │  │Prometheus│  │ Grafana  │                  │
│  │  :6379   │  │  :9090   │  │  :3000   │                  │
│  └──────────┘  └──────────┘  └──────────┘                  │
└─────────────────────────────────────────────────────────────┘
```

### Kubernetes Deployment (Production)

```yaml
# Conceptual layout
namespace: email-task-manager
├── deployments/
│   ├── app-deployment (replicas: 2-5)
│   ├── api-deployment (replicas: 2-5)
│   └── worker-deployment (replicas: 1-3)
├── services/
│   ├── app-service (ClusterIP)
│   ├── api-service (ClusterIP)
│   └── external-service (LoadBalancer)
├── configmaps/
│   └── app-config
├── secrets/
│   ├── db-credentials
│   ├── api-keys
│   └── jwt-secret
└── ingress/
    └── main-ingress
```

---

## Design Patterns

### 1. Repository Pattern
```python
class TaskRepository:
    def __init__(self, session: Session):
        self.session = session
    
    def get_by_id(self, id: int) -> Task:
        ...
    
    def get_all(self, filters: Dict) -> List[Task]:
        ...
    
    def save(self, task: Task) -> Task:
        ...
```

### 2. Service Layer Pattern
```python
class TaskService:
    def __init__(self, repository: TaskRepository):
        self.repository = repository
    
    def create_task(self, data: TaskDTO) -> Task:
        # Business logic here
        task = Task(**data)
        return self.repository.save(task)
```

### 3. Factory Pattern
```python
def create_ai_service(settings) -> AIService:
    """Factory for creating configured AI service."""
    return AIService(
        openai_api_key=settings.ai.openai_api_key,
        gemini_api_key=settings.ai.gemini_api_key,
        default_provider=settings.ai.provider,
    )
```

### 4. Strategy Pattern
```python
class BaseAIProvider(ABC):
    @abstractmethod
    async def analyze_email(self, email: EmailContent) -> AIResponse:
        pass

class OpenAIProvider(BaseAIProvider):
    async def analyze_email(self, email: EmailContent) -> AIResponse:
        # OpenAI-specific implementation
        ...

class GeminiProvider(BaseAIProvider):
    async def analyze_email(self, email: EmailContent) -> AIResponse:
        # Gemini-specific implementation
        ...
```

### 5. Observer Pattern
```python
# Notification system uses observer pattern
class NotificationService:
    async def notify(self, event: Event):
        for channel in self.channels:
            await channel.send(event)
```

---

## Technology Stack

| Layer | Technology | Purpose |
|-------|------------|---------|
| **Frontend** | Streamlit | Web UI framework |
| **API** | FastAPI | REST API framework |
| **ORM** | SQLAlchemy | Database abstraction |
| **Database** | PostgreSQL / SQLite | Data persistence |
| **Cache** | Redis | Session & rate limiting |
| **AI** | OpenAI, Gemini | Task analysis |
| **Email** | Gmail API | Email integration |
| **Auth** | JWT, bcrypt | Authentication |
| **Containerization** | Docker | Container runtime |
| **Orchestration** | Docker Compose / K8s | Container orchestration |
| **CI/CD** | GitHub Actions | Automation pipeline |
| **Monitoring** | Prometheus + Grafana | Metrics & dashboards |

---

## Performance Considerations

### Caching Strategy

```
┌─────────────────┐
│    Request      │
└────────┬────────┘
         │
         ▼
┌─────────────────┐    Cache Hit    ┌─────────────────┐
│   Cache Layer   │────────────────►│    Response     │
│    (Redis)      │                 │                 │
└────────┬────────┘                 └─────────────────┘
         │
         │ Cache Miss
         ▼
┌─────────────────┐
│    Database     │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Update Cache   │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│    Response     │
└─────────────────┘
```

### Database Optimization

1. **Indexing**: Index on frequently queried columns
2. **Connection Pooling**: SQLAlchemy connection pool
3. **Query Optimization**: Eager loading for related entities
4. **Pagination**: Limit result sets with offset/limit

### API Rate Limiting

```
User Tier      | Requests/min | Burst | Tokens/day
───────────────┼──────────────┼───────┼───────────
Free           | 30           | 10    | 10,000
Professional   | 60           | 20    | 100,000
Enterprise     | 120          | 50    | Unlimited
```

---

## Appendix

### A. Environment Variables

```bash
# Application
ENV=production
DEBUG=false

# Database
DB_DRIVER=postgresql
DB_HOST=localhost
DB_PORT=5432
DB_NAME=email_tasks
DB_USER=postgres
DB_PASSWORD=secret

# AI Providers
AI_PROVIDER=openai
OPENAI_API_KEY=sk-...
GEMINI_API_KEY=...

# Security
JWT_SECRET_KEY=your-secret-key
```

### B. Error Code Reference

| Code | Category | Description |
|------|----------|-------------|
| AUTH_001 | Auth | Authentication failed |
| AUTH_002 | Auth | Invalid credentials |
| AUTH_003 | Auth | Token expired |
| DB_001 | Database | Database error |
| DB_002 | Database | Record not found |
| TASK_001 | Task | Task error |
| AI_001 | AI | AI service error |
| RATE_001 | Rate Limit | Rate limit exceeded |

---

*This document is maintained by the Engineering Team and should be updated with any significant architectural changes.*