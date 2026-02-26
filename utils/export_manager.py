"""
Export functionality for tasks - Excel, PDF, JSON
"""
import pandas as pd
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter, A4
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
import json
from datetime import datetime
from pathlib import Path

class ExportManager:
    def __init__(self, export_dir='exports'):
        self.export_dir = Path(export_dir)
        self.export_dir.mkdir(exist_ok=True)
    
    def export_to_excel(self, tasks, filename=None):
        """Export tasks to Excel with formatting"""
        if filename is None:
            filename = f"tasks_export_{datetime.now().strftime('%Y%m%d_%H%M%S')}.xlsx"
        
        filepath = self.export_dir / filename
        
        # Create workbook
        wb = Workbook()
        ws = wb.active
        ws.title = "Tasks"
        
        # Headers
        headers = ['ID', 'Task Number', 'Title', 'Status', 'Priority', 'Assigned To', 
                   'Due Date', 'Created', 'Progress %', 'Project']
        ws.append(headers)
        
        # Style headers
        header_fill = PatternFill(start_color="366092", end_color="366092", fill_type="solid")
        header_font = Font(bold=True, color="FFFFFF")
        
        for cell in ws[1]:
            cell.fill = header_fill
            cell.font = header_font
            cell.alignment = Alignment(horizontal='center')
        
        # Add data
        for task in tasks:
            row = [
                task.id,
                task.task_number or '',
                task.title,
                task.status.value if hasattr(task.status, 'value') else str(task.status),
                task.priority.value if hasattr(task.priority, 'value') else str(task.priority),
                task.assignee.username if task.assignee else 'Unassigned',
                task.due_date.strftime('%Y-%m-%d') if task.due_date else '',
                task.created_at.strftime('%Y-%m-%d %H:%M') if task.created_at else '',
                task.progress_percentage or 0,
                task.project.name if task.project else ''
            ]
            ws.append(row)
        
        # Auto-adjust column widths
        for column in ws.columns:
            max_length = 0
            column_letter = column[0].column_letter
            for cell in column:
                try:
                    if len(str(cell.value)) > max_length:
                        max_length = len(str(cell.value))
                except:
                    pass
            adjusted_width = min(max_length + 2, 50)
            ws.column_dimensions[column_letter].width = adjusted_width
        
        wb.save(filepath)
        return str(filepath)
    
    def export_to_pdf(self, tasks, filename=None):
        """Export tasks to PDF report"""
        if filename is None:
            filename = f"tasks_report_{datetime.now().strftime('%Y%m%d_%H%M%S')}.pdf"
        
        filepath = self.export_dir / filename
        
        # Create PDF
        doc = SimpleDocTemplate(str(filepath), pagesize=A4)
        elements = []
        
        # Styles
        styles = getSampleStyleSheet()
        title_style = ParagraphStyle(
            'CustomTitle',
            parent=styles['Heading1'],
            fontSize=24,
            textColor=colors.HexColor('#366092'),
            spaceAfter=30
        )
        
        # Title
        title = Paragraph("Task Management Report", title_style)
        elements.append(title)
        
        # Date
        date_text = Paragraph(
            f"Generated: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}",
            styles['Normal']
        )
        elements.append(date_text)
        elements.append(Spacer(1, 20))
        
        # Summary statistics
        total = len(tasks)
        completed = sum(1 for t in tasks if hasattr(t.status, 'value') and t.status.value == 'completed')
        
        summary = Paragraph(
            f"<b>Summary:</b> Total Tasks: {total} | Completed: {completed} | In Progress: {total - completed}",
            styles['Normal']
        )
        elements.append(summary)
        elements.append(Spacer(1, 20))
        
        # Tasks table
        data = [['ID', 'Title', 'Status', 'Priority', 'Due Date']]
        
        for task in tasks[:50]:  # Limit to 50 tasks for PDF
            row = [
                str(task.id),
                task.title[:40] + '...' if len(task.title) > 40 else task.title,
                task.status.value if hasattr(task.status, 'value') else str(task.status),
                task.priority.value if hasattr(task.priority, 'value') else str(task.priority),
                task.due_date.strftime('%Y-%m-%d') if task.due_date else 'N/A'
            ]
            data.append(row)
        
        # Create table
        table = Table(data, colWidths=[0.5*inch, 3*inch, 1*inch, 1*inch, 1*inch])
        table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#366092')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, 0), 12),
            ('BOTTOMPADDING', (0, 0), (-1, 0), 12),
            ('BACKGROUND', (0, 1), (-1, -1), colors.beige),
            ('GRID', (0, 0), (-1, -1), 1, colors.black)
        ]))
        
        elements.append(table)
        
        # Build PDF
        doc.build(elements)
        return str(filepath)
    
    def export_to_json(self, tasks, filename=None):
        """Export tasks to JSON"""
        if filename is None:
            filename = f"tasks_export_{datetime.now().strftime('%Y%m%d_%H%M%S')}.json"
        
        filepath = self.export_dir / filename
        
        tasks_data = []
        for task in tasks:
            task_dict = {
                'id': task.id,
                'task_number': task.task_number,
                'title': task.title,
                'description': task.description,
                'status': task.status.value if hasattr(task.status, 'value') else str(task.status),
                'priority': task.priority.value if hasattr(task.priority, 'value') else str(task.priority),
                'assigned_to': task.assignee.username if task.assignee else None,
                'created_by': task.creator.username if task.creator else None,
                'project': task.project.name if task.project else None,
                'due_date': task.due_date.isoformat() if task.due_date else None,
                'created_at': task.created_at.isoformat() if task.created_at else None,
                'completed_at': task.completed_at.isoformat() if task.completed_at else None,
                'progress_percentage': task.progress_percentage,
                'estimated_hours': task.estimated_hours,
                'actual_hours': task.actual_hours,
                'tags': task.tags
            }
            tasks_data.append(task_dict)
        
        with open(filepath, 'w', encoding='utf-8') as f:
            json.dump(tasks_data, f, indent=2, ensure_ascii=False)
        
        return str(filepath)
    
    def export_to_csv(self, tasks, filename=None):
        """Export tasks to CSV"""
        if filename is None:
            filename = f"tasks_export_{datetime.now().strftime('%Y%m%d_%H%M%S')}.csv"
        
        filepath = self.export_dir / filename
        
        # Prepare data
        data = []
        for task in tasks:
            data.append({
                'ID': task.id,
                'Task Number': task.task_number,
                'Title': task.title,
                'Status': task.status.value if hasattr(task.status, 'value') else str(task.status),
                'Priority': task.priority.value if hasattr(task.priority, 'value') else str(task.priority),
                'Assigned To': task.assignee.username if task.assignee else 'Unassigned',
                'Project': task.project.name if task.project else '',
                'Due Date': task.due_date.strftime('%Y-%m-%d') if task.due_date else '',
                'Created': task.created_at.strftime('%Y-%m-%d %H:%M') if task.created_at else '',
                'Progress %': task.progress_percentage or 0
            })
        
        df = pd.DataFrame(data)
        df.to_csv(filepath, index=False, encoding='utf-8-sig')
        
        return str(filepath)
    
    def import_from_json(self, filepath):
        """Import tasks from JSON file"""
        with open(filepath, 'r', encoding='utf-8') as f:
            tasks_data = json.load(f)
        return tasks_data
    
    def import_from_csv(self, filepath):
        """Import tasks from CSV file"""
        df = pd.read_csv(filepath)
        return df.to_dict('records')
