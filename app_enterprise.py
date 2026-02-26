"""
Enterprise-grade Streamlit application with advanced features
"""
import streamlit as st
import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
from datetime import datetime, timedelta
import os
from dotenv import load_dotenv
import json

# Import custom modules
from models.database_enterprise import DatabaseManager, User, Task, Project, TaskStatus, TaskPriority, UserRole
from utils.gmail_client import GmailClient
from utils.ai_analyzer import AITaskAnalyzer
from utils.auth import AuthManager
from utils.notifications import NotificationManager
from utils.export_manager import ExportManager

# Load environment variables
load_dotenv()

# Page configuration
st.set_page_config(
    page_title="📧 Enterprise Task Manager",
    page_icon="📧",
    layout="wide",
    initial_sidebar_state="expanded"
)

# Initialize session state
if 'db' not in st.session_state:
    st.session_state.db = DatabaseManager()
if 'gmail_client' not in st.session_state:
    st.session_state.gmail_client = GmailClient()
if 'ai_analyzer' not in st.session_state:
    st.session_state.ai_analyzer = AITaskAnalyzer()
if 'auth_manager' not in st.session_state:
    st.session_state.auth_manager = AuthManager()
if 'notification_manager' not in st.session_state:
    st.session_state.notification_manager = NotificationManager()
if 'export_manager' not in st.session_state:
    st.session_state.export_manager = ExportManager()
if 'authenticated' not in st.session_state:
    st.session_state.authenticated = False
if 'current_user' not in st.session_state:
    st.session_state.current_user = None
if 'gmail_authenticated' not in st.session_state:
    st.session_state.gmail_authenticated = False

# Custom CSS - Enterprise theme
st.markdown("""
<style>
    .main-header {
        font-size: 2.5rem;
        font-weight: bold;
        background: linear-gradient(90deg, #667eea 0%, #764ba2 100%);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        text-align: center;
        margin-bottom: 2rem;
    }
    .task-card {
        padding: 1.5rem;
        border-radius: 10px;
        border: 1px solid #e0e0e0;
        margin-bottom: 1rem;
        background: linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%);
        box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
        transition: transform 0.2s;
    }
    .task-card:hover {
        transform: translateY(-2px);
        box-shadow: 0 6px 12px rgba(0, 0, 0, 0.15);
    }
    .priority-critical {
        border-left: 6px solid #d32f2f;
    }
    .priority-high {
        border-left: 6px solid #ff5722;
    }
    .priority-medium {
        border-left: 6px solid #ff9800;
    }
    .priority-low {
        border-left: 6px solid #4caf50;
    }
    .stat-box {
        padding: 1.5rem;
        border-radius: 10px;
        text-align: center;
        color: white;
        font-weight: bold;
        box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
    }
    .metric-card {
        background: white;
        padding: 1rem;
        border-radius: 8px;
        box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
    }
    .stButton>button {
        border-radius: 8px;
        padding: 0.5rem 1rem;
        font-weight: 600;
    }
</style>
""", unsafe_allow_html=True)

def login_page():
    """Display login page"""
    st.markdown('<h1 class="main-header">🔐 Enterprise Task Manager Login</h1>', unsafe_allow_html=True)
    
    tab1, tab2 = st.tabs(["Login", "Register"])
    
    with tab1:
        with st.form("login_form"):
            st.subheader("Login to Your Account")
            username = st.text_input("Username or Email")
            password = st.text_input("Password", type="password")
            remember_me = st.checkbox("Remember Me")
            
            col1, col2 = st.columns(2)
            with col1:
                submit = st.form_submit_button("Login", use_container_width=True)
            with col2:
                demo_login = st.form_submit_button("Demo Login", use_container_width=True)
            
            if submit:
                if username and password:
                    # Try username or email
                    user = st.session_state.db.get_user_by_username(username)
                    if not user:
                        user = st.session_state.db.get_user_by_email(username)
                    
                    if user and st.session_state.auth_manager.verify_password(password, user.password_hash):
                        st.session_state.authenticated = True
                        st.session_state.current_user = user
                        user.last_login = datetime.utcnow()
                        st.session_state.db.session.commit()
                        st.success(f"Welcome back, {user.full_name or user.username}!")
                        st.rerun()
                    else:
                        st.error("Invalid username/email or password")
                else:
                    st.error("Please enter username and password")
            
            if demo_login:
                # Create demo user if not exists
                demo_user = st.session_state.db.get_user_by_username("demo")
                if not demo_user:
                    password_hash = st.session_state.auth_manager.hash_password("demo123")
                    demo_user = st.session_state.db.create_user(
                        username="demo",
                        email="demo@example.com",
                        password_hash=password_hash,
                        full_name="Demo User",
                        role=UserRole.ADMIN,
                        department="Demo Department"
                    )
                
                st.session_state.authenticated = True
                st.session_state.current_user = demo_user
                st.success("Logged in as Demo User!")
                st.rerun()
    
    with tab2:
        with st.form("register_form"):
            st.subheader("Create New Account")
            new_username = st.text_input("Username*")
            new_email = st.text_input("Email*")
            new_password = st.text_input("Password*", type="password")
            confirm_password = st.text_input("Confirm Password*", type="password")
            full_name = st.text_input("Full Name")
            department = st.text_input("Department")
            
            register = st.form_submit_button("Register", use_container_width=True)
            
            if register:
                if not all([new_username, new_email, new_password, confirm_password]):
                    st.error("Please fill all required fields")
                elif new_password != confirm_password:
                    st.error("Passwords don't match")
                elif st.session_state.db.get_user_by_username(new_username):
                    st.error("Username already exists")
                elif st.session_state.db.get_user_by_email(new_email):
                    st.error("Email already registered")
                else:
                    password_hash = st.session_state.auth_manager.hash_password(new_password)
                    user = st.session_state.db.create_user(
                        username=new_username,
                        email=new_email,
                        password_hash=password_hash,
                        full_name=full_name,
                        department=department,
                        role=UserRole.USER
                    )
                    st.success("Account created successfully! Please login.")

def display_dashboard():
    """Display enhanced dashboard"""
    st.markdown('<h1 class="main-header">📊 Enterprise Dashboard</h1>', unsafe_allow_html=True)
    
    user = st.session_state.current_user
    
    # Welcome message
    st.write(f"Welcome, **{user.full_name or user.username}** ({user.role.value if hasattr(user.role, 'value') else user.role})")
    
    # Get statistics
    all_tasks = st.session_state.db.get_all_tasks()
    my_tasks = st.session_state.db.get_all_tasks(user_id=user.id)
    stats = st.session_state.db.get_task_statistics(user_id=user.id)
    
    # KPI Metrics
    col1, col2, col3, col4, col5 = st.columns(5)
    
    with col1:
        st.markdown(f"""
        <div class="stat-box" style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);">
            <h2>{len(my_tasks)}</h2>
            <p>My Tasks</p>
        </div>
        """, unsafe_allow_html=True)
    
    with col2:
        pending = sum(1 for t in my_tasks if t.status in [TaskStatus.TODO, TaskStatus.BACKLOG])
        st.markdown(f"""
        <div class="stat-box" style="background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);">
            <h2>{pending}</h2>
            <p>Pending</p>
        </div>
        """, unsafe_allow_html=True)
    
    with col3:
        in_progress = sum(1 for t in my_tasks if t.status == TaskStatus.IN_PROGRESS)
        st.markdown(f"""
        <div class="stat-box" style="background: linear-gradient(135deg, #4facfe 0%, #00f2fe 100%);">
            <h2>{in_progress}</h2>
            <p>In Progress</p>
        </div>
        """, unsafe_allow_html=True)
    
    with col4:
        completed = sum(1 for t in my_tasks if t.status == TaskStatus.COMPLETED)
        st.markdown(f"""
        <div class="stat-box" style="background: linear-gradient(135deg, #43e97b 0%, #38f9d7 100%);">
            <h2>{completed}</h2>
            <p>Completed</p>
        </div>
        """, unsafe_allow_html=True)
    
    with col5:
        overdue = stats.get('overdue', 0)
        st.markdown(f"""
        <div class="stat-box" style="background: linear-gradient(135deg, #fa709a 0%, #fee140 100%);">
            <h2>{overdue}</h2>
            <p>Overdue</p>
        </div>
        """, unsafe_allow_html=True)
    
    st.markdown("<br>", unsafe_allow_html=True)
    
    # Charts row
    col1, col2, col3 = st.columns(3)
    
    with col1:
        # Status distribution
        if my_tasks:
            status_data = {}
            for task in my_tasks:
                status = task.status.value if hasattr(task.status, 'value') else str(task.status)
                status_data[status] = status_data.get(status, 0) + 1
            
            fig = px.pie(
                values=list(status_data.values()),
                names=list(status_data.keys()),
                title='Task Status Distribution',
                color_discrete_sequence=px.colors.qualitative.Set3
            )
            st.plotly_chart(fig, use_container_width=True)
    
    with col2:
        # Priority distribution
        if my_tasks:
            priority_data = {}
            for task in my_tasks:
                priority = task.priority.value if hasattr(task.priority, 'value') else str(task.priority)
                priority_data[priority] = priority_data.get(priority, 0) + 1
            
            fig = px.bar(
                x=list(priority_data.keys()),
                y=list(priority_data.values()),
                title='Priority Distribution',
                labels={'x': 'Priority', 'y': 'Count'},
                color=list(priority_data.keys()),
                color_discrete_map={
                    'critical': '#d32f2f',
                    'high': '#ff5722',
                    'medium': '#ff9800',
                    'low': '#4caf50'
                }
            )
            st.plotly_chart(fig, use_container_width=True)
    
    with col3:
        # Progress gauge
        if my_tasks:
            completed_count = sum(1 for t in my_tasks if t.status == TaskStatus.COMPLETED)
            completion_rate = (completed_count / len(my_tasks)) * 100
            
            fig = go.Figure(go.Indicator(
                mode="gauge+number+delta",
                value=completion_rate,
                title={'text': "Completion Rate"},
                delta={'reference': 75},
                gauge={
                    'axis': {'range': [None, 100]},
                    'bar': {'color': "#667eea"},
                    'steps': [
                        {'range': [0, 50], 'color': "#ffcdd2"},
                        {'range': [50, 75], 'color': "#fff9c4"},
                        {'range': [75, 100], 'color': "#c8e6c9"}
                    ],
                    'threshold': {
                        'line': {'color': "red", 'width': 4},
                        'thickness': 0.75,
                        'value': 90
                    }
                }
            ))
            st.plotly_chart(fig, use_container_width=True)
    
    # Recent tasks and activity
    col1, col2 = st.columns(2)
    
    with col1:
        st.subheader("📋 Recent Tasks")
        recent_tasks = my_tasks[:5]
        for task in recent_tasks:
            priority_class = f"priority-{task.priority.value if hasattr(task.priority, 'value') else task.priority}"
            status_emoji = {
                'completed': '✅',
                'in_progress': '🔄',
                'todo': '⏳',
                'backlog': '📝'
            }.get(task.status.value if hasattr(task.status, 'value') else str(task.status), '❓')
            
            st.markdown(f"""
            <div class="task-card {priority_class}">
                <h4>{status_emoji} {task.title[:50]}</h4>
                <small>Due: {task.due_date.strftime('%Y-%m-%d') if task.due_date else 'No deadline'}</small>
            </div>
            """, unsafe_allow_html=True)
    
    with col2:
        st.subheader("📈 Recent Activity")
        activities = st.session_state.db.get_activity_logs(user_id=user.id, limit=10)
        for activity in activities:
            st.write(f"🔸 **{activity.action}** - {activity.details[:60]}")
            st.caption(activity.created_at.strftime('%Y-%m-%d %H:%M'))

def display_tasks():
    """Display tasks with advanced filtering"""
    st.header("📋 Task Management")
    
    user = st.session_state.current_user
    
    # Action buttons
    col1, col2, col3, col4 = st.columns(4)
    with col1:
        if st.button("➕ New Task", use_container_width=True):
            st.session_state.show_task_form = True
    with col2:
        if st.button("📥 Import", use_container_width=True):
            st.session_state.show_import = True
    with col3:
        export_format = st.selectbox("Export", ["Excel", "PDF", "CSV", "JSON"], key="export_format")
    with col4:
        if st.button("📤 Export", use_container_width=True):
            tasks = st.session_state.db.get_all_tasks()
            if export_format == "Excel":
                filepath = st.session_state.export_manager.export_to_excel(tasks)
            elif export_format == "PDF":
                filepath = st.session_state.export_manager.export_to_pdf(tasks)
            elif export_format == "CSV":
                filepath = st.session_state.export_manager.export_to_csv(tasks)
            else:
                filepath = st.session_state.export_manager.export_to_json(tasks)
            
            st.success(f"Exported to: {filepath}")
            with open(filepath, 'rb') as f:
                st.download_button(
                    label=f"Download {export_format}",
                    data=f,
                    file_name=os.path.basename(filepath),
                    mime="application/octet-stream"
                )
    
    # Advanced filters
    with st.expander("🔍 Advanced Filters", expanded=True):
        col1, col2, col3, col4 = st.columns(4)
        
        with col1:
            status_filter = st.multiselect(
                'Status',
                ['backlog', 'todo', 'in_progress', 'in_review', 'blocked', 'completed', 'cancelled']
            )
        
        with col2:
            priority_filter = st.multiselect(
                'Priority',
                ['critical', 'high', 'medium', 'low']
            )
        
        with col3:
            assigned_filter = st.selectbox(
                'Assigned To',
                ['All', 'Me', 'Unassigned', 'Others']
            )
        
        with col4:
            sort_by = st.selectbox(
                'Sort By',
                ['Created (New)', 'Created (Old)', 'Priority', 'Due Date', 'Status']
            )
    
    # Get tasks with filters
    tasks = st.session_state.db.get_all_tasks()
    
    # Apply filters
    if status_filter:
        tasks = [t for t in tasks if (t.status.value if hasattr(t.status, 'value') else str(t.status)) in status_filter]
    
    if priority_filter:
        tasks = [t for t in tasks if (t.priority.value if hasattr(t.priority, 'value') else str(t.priority)) in priority_filter]
    
    if assigned_filter == 'Me':
        tasks = [t for t in tasks if t.assigned_to_id == user.id]
    elif assigned_filter == 'Unassigned':
        tasks = [t for t in tasks if t.assigned_to_id is None]
    elif assigned_filter == 'Others':
        tasks = [t for t in tasks if t.assigned_to_id and t.assigned_to_id != user.id]
    
    # Sort tasks
    if sort_by == 'Created (New)':
        tasks = sorted(tasks, key=lambda x: x.created_at or datetime.min, reverse=True)
    elif sort_by == 'Created (Old)':
        tasks = sorted(tasks, key=lambda x: x.created_at or datetime.min)
    elif sort_by == 'Priority':
        priority_order = {'critical': 0, 'high': 1, 'medium': 2, 'low': 3}
        tasks = sorted(tasks, key=lambda x: priority_order.get(
            x.priority.value if hasattr(x.priority, 'value') else str(x.priority), 4
        ))
    elif sort_by == 'Due Date':
        tasks = sorted(tasks, key=lambda x: x.due_date or datetime.max)
    
    # Display count
    st.write(f"**{len(tasks)}** tasks found")
    
    # Display tasks in cards
    for task in tasks:
        display_task_card(task, user)

def display_task_card(task, user):
    """Display individual task card"""
    priority_class = f"priority-{task.priority.value if hasattr(task.priority, 'value') else task.priority}"
    
    with st.container():
        st.markdown(f'<div class="task-card {priority_class}">', unsafe_allow_html=True)
        
        col1, col2, col3, col4 = st.columns([3, 1, 1, 1])
        
        with col1:
            st.markdown(f"### {task.title}")
            if task.description:
                st.markdown(f"**Description:** {task.description[:150]}...")
            if task.assignee:
                st.markdown(f"**Assigned to:** {task.assignee.username}")
            if task.project:
                st.markdown(f"**Project:** {task.project.name}")
        
        with col2:
            priority_emoji = {
                'critical': '🔴',
                'high': '🟠',
                'medium': '🟡',
                'low': '🟢'
            }.get(task.priority.value if hasattr(task.priority, 'value') else str(task.priority), '⚪')
            st.markdown(f"**Priority:** {priority_emoji}")
            st.markdown(f"**Status:** {task.status.value if hasattr(task.status, 'value') else str(task.status)}")
        
        with col3:
            if task.due_date:
                days_left = (task.due_date - datetime.now()).days
                if days_left < 0:
                    st.error(f"Overdue by {abs(days_left)} days")
                elif days_left == 0:
                    st.warning("Due today!")
                else:
                    st.info(f"Due in {days_left} days")
            
            if task.progress_percentage is not None:
                st.progress(task.progress_percentage / 100)
                st.caption(f"{task.progress_percentage}% complete")
        
        with col4:
            if st.button("👁️ View", key=f"view_{task.id}"):
                st.session_state.selected_task = task.id
                st.session_state.show_task_detail = True
            
            if st.button("✏️ Edit", key=f"edit_{task.id}"):
                st.session_state.edit_task = task.id
            
            if st.button("🗑️ Delete", key=f"delete_{task.id}"):
                st.session_state.db.delete_task(task.id)
                st.success("Task deleted!")
                st.rerun()
        
        st.markdown('</div>', unsafe_allow_html=True)
        st.markdown("<br>", unsafe_allow_html=True)

# Main app
def main():
    if not st.session_state.authenticated:
        login_page()
        return
    
    # Sidebar
    with st.sidebar:
        st.image("https://img.icons8.com/fluency/96/business.png", width=80)
        st.title("📧 Enterprise Task Manager")
        
        user = st.session_state.current_user
        st.write(f"👤 {user.username}")
        st.caption(f"{user.role.value if hasattr(user.role, 'value') else user.role}")
        
        st.markdown("---")
        
        # Navigation
        st.subheader("📍 Navigation")
        page = st.radio(
            "",
            ["📊 Dashboard", "📋 Tasks", "📁 Projects", "👥 Team", "📈 Analytics", "⚙️ Settings"]
        )
        
        st.markdown("---")
        
        # Quick actions
        st.subheader("⚡ Quick Actions")
        if st.button("➕ New Task", use_container_width=True):
            st.session_state.show_quick_task = True
        
        if st.button("🔄 Sync Gmail", use_container_width=True):
            st.info("Gmail sync feature coming soon!")
        
        st.markdown("---")
        
        # Logout
        if st.button("🚪 Logout", use_container_width=True):
            st.session_state.authenticated = False
            st.session_state.current_user = None
            st.rerun()
    
    # Main content
    if page == "📊 Dashboard":
        display_dashboard()
    elif page == "📋 Tasks":
        display_tasks()
    elif page == "📁 Projects":
        st.header("📁 Projects")
        st.info("Project management coming soon!")
    elif page == "👥 Team":
        st.header("👥 Team Management")
        st.info("Team management coming soon!")
    elif page == "📈 Analytics":
        st.header("📈 Analytics")
        st.info("Advanced analytics coming soon!")
    elif page == "⚙️ Settings":
        st.header("⚙️ Settings")
        st.info("Settings coming soon!")

if __name__ == "__main__":
    main()
