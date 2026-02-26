"""
Export Service - Document Generation Module

This module provides export functionality for tasks and reports
in multiple formats including Excel, PDF, and CSV.

Features:
- Excel export with formatting and charts
- PDF report generation
- CSV export for data interchange
- Template-based document generation
- Async file generation support

Author: Email Task Manager Team
Version: 2.0.0
"""

import csv
import io
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from pathlib import Path
from typing import Any, Dict, List, Optional, Union

from src.core.exceptions import FileOperationError
from src.core.logging_config import get_logger

logger = get_logger(__name__)


# =============================================================================
# ENUMS AND DATA CLASSES
# =============================================================================

class ExportFormat(str, Enum):
    """Supported export formats."""
    EXCEL = "xlsx"
    PDF = "pdf"
    CSV = "csv"
    JSON = "json"


@dataclass
class ExportColumn:
    """Defines a column for export."""
    name: str
    field: str
    width: int = 15
    format_type: str = "text"  # text, date, number, currency, percentage
    header_style: Optional[Dict[str, Any]] = None


@dataclass
class ExportOptions:
    """Options for export operations."""
    title: str = "Export"
    subtitle: Optional[str] = None
    include_headers: bool = True
    include_summary: bool = True
    include_charts: bool = False
    date_format: str = "%Y-%m-%d %H:%M"
    filename_prefix: str = "export"
    author: str = "Email Task Manager"
    columns: List[ExportColumn] = field(default_factory=list)


@dataclass
class ExportResult:
    """Result of an export operation."""
    success: bool
    format: ExportFormat
    file_path: Optional[Path] = None
    file_data: Optional[bytes] = None
    filename: str = ""
    file_size: int = 0
    records_exported: int = 0
    error_message: Optional[str] = None


# =============================================================================
# ABSTRACT BASE EXPORTER
# =============================================================================

class BaseExporter(ABC):
    """Abstract base class for exporters."""

    def __init__(self, options: Optional[ExportOptions] = None):
        self.options = options or ExportOptions()

    @abstractmethod
    def export(self, data: List[Dict[str, Any]]) -> ExportResult:
        """Export data to the specific format."""
        pass

    @property
    @abstractmethod
    def format(self) -> ExportFormat:
        """Return the export format."""
        pass

    def _generate_filename(self, extension: str) -> str:
        """Generate a unique filename with timestamp."""
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        return f"{self.options.filename_prefix}_{timestamp}.{extension}"

    def _format_value(self, value: Any, format_type: str) -> str:
        """Format a value based on its type."""
        if value is None:
            return ""

        if format_type == "date" and isinstance(value, datetime):
            return value.strftime(self.options.date_format)

        if format_type == "number" and isinstance(value, (int, float)):
            return f"{value:,.2f}"

        if format_type == "currency" and isinstance(value, (int, float)):
            return f"${value:,.2f}"

        if format_type == "percentage" and isinstance(value, (int, float)):
            return f"{value:.1f}%"

        return str(value)


# =============================================================================
# CSV EXPORTER
# =============================================================================

class CSVExporter(BaseExporter):
    """Export data to CSV format."""

    @property
    def format(self) -> ExportFormat:
        return ExportFormat.CSV

    def export(self, data: List[Dict[str, Any]]) -> ExportResult:
        """Export data to CSV format."""
        try:
            if not data:
                return ExportResult(
                    success=True,
                    format=self.format,
                    filename=self._generate_filename("csv"),
                    file_data=b"",
                    records_exported=0,
                )

            output = io.StringIO()

            # Determine columns
            if self.options.columns:
                fieldnames = [col.field for col in self.options.columns]
                header_names = [col.name for col in self.options.columns]
            else:
                fieldnames = list(data[0].keys())
                header_names = fieldnames

            writer = csv.DictWriter(
                output,
                fieldnames=fieldnames,
                extrasaction='ignore',
            )

            # Write headers
            if self.options.include_headers:
                writer.writerow(dict(zip(fieldnames, header_names)))

            # Write data
            for row in data:
                formatted_row = {}
                for i, field in enumerate(fieldnames):
                    value = row.get(field, "")
                    if self.options.columns and i < len(self.options.columns):
                        format_type = self.options.columns[i].format_type
                        formatted_row[field] = self._format_value(value, format_type)
                    else:
                        formatted_row[field] = str(value) if value is not None else ""
                writer.writerow(formatted_row)

            csv_content = output.getvalue().encode('utf-8-sig')  # BOM for Excel compatibility
            filename = self._generate_filename("csv")

            logger.info(f"CSV export completed: {len(data)} records")

            return ExportResult(
                success=True,
                format=self.format,
                filename=filename,
                file_data=csv_content,
                file_size=len(csv_content),
                records_exported=len(data),
            )

        except Exception as e:
            logger.error(f"CSV export failed: {e}")
            return ExportResult(
                success=False,
                format=self.format,
                error_message=str(e),
            )


# =============================================================================
# EXCEL EXPORTER
# =============================================================================

class ExcelExporter(BaseExporter):
    """Export data to Excel format with formatting and optional charts."""

    @property
    def format(self) -> ExportFormat:
        return ExportFormat.EXCEL

    def export(self, data: List[Dict[str, Any]]) -> ExportResult:
        """Export data to Excel format."""
        try:
            from openpyxl import Workbook
            from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
            from openpyxl.utils import get_column_letter
            from openpyxl.chart import PieChart, BarChart, Reference

            wb = Workbook()
            ws = wb.active
            ws.title = self.options.title[:31]  # Excel sheet name limit

            # Styles
            header_font = Font(bold=True, color="FFFFFF")
            header_fill = PatternFill(start_color="4472C4", end_color="4472C4", fill_type="solid")
            header_alignment = Alignment(horizontal="center", vertical="center")
            border = Border(
                left=Side(style='thin'),
                right=Side(style='thin'),
                top=Side(style='thin'),
                bottom=Side(style='thin')
            )

            current_row = 1

            # Add title
            ws.cell(row=current_row, column=1, value=self.options.title)
            ws.cell(row=current_row, column=1).font = Font(bold=True, size=16)
            ws.merge_cells(start_row=current_row, start_column=1, end_row=current_row, end_column=5)
            current_row += 1

            # Add subtitle/date
            if self.options.subtitle:
                ws.cell(row=current_row, column=1, value=self.options.subtitle)
            else:
                ws.cell(row=current_row, column=1, value=f"Generated: {datetime.now().strftime(self.options.date_format)}")
            current_row += 2

            if not data:
                ws.cell(row=current_row, column=1, value="No data available")
                output = io.BytesIO()
                wb.save(output)
                return ExportResult(
                    success=True,
                    format=self.format,
                    filename=self._generate_filename("xlsx"),
                    file_data=output.getvalue(),
                    records_exported=0,
                )

            # Determine columns
            if self.options.columns:
                columns = self.options.columns
            else:
                columns = [
                    ExportColumn(name=key.replace("_", " ").title(), field=key)
                    for key in data[0].keys()
                ]

            # Write headers
            header_row = current_row
            for col_idx, column in enumerate(columns, 1):
                cell = ws.cell(row=current_row, column=col_idx, value=column.name)
                cell.font = header_font
                cell.fill = header_fill
                cell.alignment = header_alignment
                cell.border = border
                ws.column_dimensions[get_column_letter(col_idx)].width = column.width

            current_row += 1
            data_start_row = current_row

            # Write data
            for row_data in data:
                for col_idx, column in enumerate(columns, 1):
                    value = row_data.get(column.field, "")
                    formatted_value = self._format_value(value, column.format_type)

                    cell = ws.cell(row=current_row, column=col_idx, value=formatted_value)
                    cell.border = border

                    # Alignment based on format type
                    if column.format_type in ("number", "currency", "percentage"):
                        cell.alignment = Alignment(horizontal="right")

                current_row += 1

            # Add summary row if requested
            if self.options.include_summary:
                current_row += 1
                ws.cell(row=current_row, column=1, value=f"Total Records: {len(data)}")
                ws.cell(row=current_row, column=1).font = Font(bold=True)

            # Add charts if requested
            if self.options.include_charts and len(data) > 0:
                self._add_charts(wb, ws, data, columns, header_row, data_start_row)

            # Save to bytes
            output = io.BytesIO()
            wb.save(output)
            excel_content = output.getvalue()
            filename = self._generate_filename("xlsx")

            logger.info(f"Excel export completed: {len(data)} records")

            return ExportResult(
                success=True,
                format=self.format,
                filename=filename,
                file_data=excel_content,
                file_size=len(excel_content),
                records_exported=len(data),
            )

        except ImportError:
            logger.error("openpyxl package not installed")
            return ExportResult(
                success=False,
                format=self.format,
                error_message="Excel export requires openpyxl package",
            )
        except Exception as e:
            logger.error(f"Excel export failed: {e}")
            return ExportResult(
                success=False,
                format=self.format,
                error_message=str(e),
            )

    def _add_charts(
        self,
        wb,
        ws,
        data: List[Dict],
        columns: List[ExportColumn],
        header_row: int,
        data_start_row: int
    ):
        """Add charts to the workbook."""
        try:
            from openpyxl.chart import PieChart, BarChart, Reference

            # Create a new sheet for charts
            chart_ws = wb.create_sheet(title="Charts")

            # Simple status distribution chart if status column exists
            status_counts = {}
            for row in data:
                status = row.get("status", "Unknown")
                status_counts[status] = status_counts.get(status, 0) + 1

            if status_counts:
                # Write chart data
                chart_ws.cell(row=1, column=1, value="Status")
                chart_ws.cell(row=1, column=2, value="Count")
                for i, (status, count) in enumerate(status_counts.items(), 2):
                    chart_ws.cell(row=i, column=1, value=status)
                    chart_ws.cell(row=i, column=2, value=count)

                # Create pie chart
                pie = PieChart()
                pie.title = "Task Status Distribution"
                labels = Reference(chart_ws, min_col=1, min_row=2, max_row=len(status_counts) + 1)
                data_ref = Reference(chart_ws, min_col=2, min_row=1, max_row=len(status_counts) + 1)
                pie.add_data(data_ref, titles_from_data=True)
                pie.set_categories(labels)
                chart_ws.add_chart(pie, "D1")

        except Exception as e:
            logger.warning(f"Failed to add charts: {e}")


# =============================================================================
# PDF EXPORTER
# =============================================================================

class PDFExporter(BaseExporter):
    """Export data to PDF format."""

    @property
    def format(self) -> ExportFormat:
        return ExportFormat.PDF

    def export(self, data: List[Dict[str, Any]]) -> ExportResult:
        """Export data to PDF format."""
        try:
            from reportlab.lib import colors
            from reportlab.lib.pagesizes import letter, A4
            from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
            from reportlab.lib.units import inch
            from reportlab.platypus import (
                SimpleDocTemplate, Table, TableStyle, Paragraph,
                Spacer, PageBreak
            )

            output = io.BytesIO()

            doc = SimpleDocTemplate(
                output,
                pagesize=A4,
                rightMargin=0.5 * inch,
                leftMargin=0.5 * inch,
                topMargin=0.5 * inch,
                bottomMargin=0.5 * inch,
            )

            styles = getSampleStyleSheet()
            elements = []

            # Title
            title_style = ParagraphStyle(
                'CustomTitle',
                parent=styles['Heading1'],
                fontSize=18,
                spaceAfter=12,
            )
            elements.append(Paragraph(self.options.title, title_style))

            # Subtitle/Date
            subtitle_text = self.options.subtitle or f"Generated: {datetime.now().strftime(self.options.date_format)}"
            elements.append(Paragraph(subtitle_text, styles['Normal']))
            elements.append(Spacer(1, 0.25 * inch))

            if not data:
                elements.append(Paragraph("No data available", styles['Normal']))
            else:
                # Prepare table data
                if self.options.columns:
                    headers = [col.name for col in self.options.columns]
                    fields = [col.field for col in self.options.columns]
                else:
                    headers = list(data[0].keys())
                    fields = headers

                table_data = [headers]

                for row in data:
                    row_data = []
                    for i, field in enumerate(fields):
                        value = row.get(field, "")
                        if self.options.columns and i < len(self.options.columns):
                            format_type = self.options.columns[i].format_type
                            formatted = self._format_value(value, format_type)
                        else:
                            formatted = str(value) if value is not None else ""
                        # Truncate long values
                        if len(formatted) > 50:
                            formatted = formatted[:47] + "..."
                        row_data.append(formatted)
                    table_data.append(row_data)

                # Create table
                col_widths = None
                if self.options.columns:
                    col_widths = [col.width * 5 for col in self.options.columns]

                table = Table(table_data, colWidths=col_widths, repeatRows=1)

                # Table style
                table_style = TableStyle([
                    ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#4472C4')),
                    ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
                    ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
                    ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
                    ('FONTSIZE', (0, 0), (-1, 0), 10),
                    ('BOTTOMPADDING', (0, 0), (-1, 0), 12),
                    ('BACKGROUND', (0, 1), (-1, -1), colors.white),
                    ('TEXTCOLOR', (0, 1), (-1, -1), colors.black),
                    ('FONTNAME', (0, 1), (-1, -1), 'Helvetica'),
                    ('FONTSIZE', (0, 1), (-1, -1), 8),
                    ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
                    ('GRID', (0, 0), (-1, -1), 0.5, colors.grey),
                    ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#F2F2F2')]),
                ])
                table.setStyle(table_style)
                elements.append(table)

                # Summary
                if self.options.include_summary:
                    elements.append(Spacer(1, 0.25 * inch))
                    summary_text = f"Total Records: {len(data)}"
                    elements.append(Paragraph(summary_text, styles['Normal']))

            # Build PDF
            doc.build(elements)

            pdf_content = output.getvalue()
            filename = self._generate_filename("pdf")

            logger.info(f"PDF export completed: {len(data)} records")

            return ExportResult(
                success=True,
                format=self.format,
                filename=filename,
                file_data=pdf_content,
                file_size=len(pdf_content),
                records_exported=len(data),
            )

        except ImportError:
            logger.error("reportlab package not installed")
            return ExportResult(
                success=False,
                format=self.format,
                error_message="PDF export requires reportlab package",
            )
        except Exception as e:
            logger.error(f"PDF export failed: {e}")
            return ExportResult(
                success=False,
                format=self.format,
                error_message=str(e),
            )


# =============================================================================
# JSON EXPORTER
# =============================================================================

class JSONExporter(BaseExporter):
    """Export data to JSON format."""

    @property
    def format(self) -> ExportFormat:
        return ExportFormat.JSON

    def export(self, data: List[Dict[str, Any]]) -> ExportResult:
        """Export data to JSON format."""
        try:
            import json

            export_data = {
                "title": self.options.title,
                "generated_at": datetime.now().isoformat(),
                "total_records": len(data),
                "data": data,
            }

            json_content = json.dumps(
                export_data,
                indent=2,
                default=str,  # Handle datetime and other non-serializable types
                ensure_ascii=False,
            ).encode('utf-8')

            filename = self._generate_filename("json")

            logger.info(f"JSON export completed: {len(data)} records")

            return ExportResult(
                success=True,
                format=self.format,
                filename=filename,
                file_data=json_content,
                file_size=len(json_content),
                records_exported=len(data),
            )

        except Exception as e:
            logger.error(f"JSON export failed: {e}")
            return ExportResult(
                success=False,
                format=self.format,
                error_message=str(e),
            )


# =============================================================================
# EXPORT SERVICE
# =============================================================================

class ExportService:
    """
    Unified export service supporting multiple formats.

    Usage:
        service = ExportService()

        # Export tasks to Excel
        result = service.export_tasks(tasks, ExportFormat.EXCEL)

        # Export with custom options
        options = ExportOptions(title="My Report", include_charts=True)
        result = service.export_tasks(tasks, ExportFormat.PDF, options)

        if result.success:
            with open(result.filename, 'wb') as f:
                f.write(result.file_data)
    """

    # Default column configurations for task export
    DEFAULT_TASK_COLUMNS = [
        ExportColumn("ID", "id", width=8, format_type="number"),
        ExportColumn("Title", "title", width=40),
        ExportColumn("Status", "status", width=12),
        ExportColumn("Priority", "priority", width=10),
        ExportColumn("Category", "category", width=15),
        ExportColumn("Due Date", "due_date", width=15, format_type="date"),
        ExportColumn("Progress", "progress", width=10, format_type="percentage"),
        ExportColumn("Created", "created_at", width=15, format_type="date"),
    ]

    def __init__(self):
        self._exporters: Dict[ExportFormat, type] = {
            ExportFormat.CSV: CSVExporter,
            ExportFormat.EXCEL: ExcelExporter,
            ExportFormat.PDF: PDFExporter,
            ExportFormat.JSON: JSONExporter,
        }

    def get_exporter(
        self,
        format: ExportFormat,
        options: Optional[ExportOptions] = None
    ) -> BaseExporter:
        """Get an exporter instance for the specified format."""
        exporter_class = self._exporters.get(format)
        if not exporter_class:
            raise ValueError(f"Unsupported export format: {format}")
        return exporter_class(options)

    def export_tasks(
        self,
        tasks: List[Dict[str, Any]],
        format: ExportFormat = ExportFormat.EXCEL,
        options: Optional[ExportOptions] = None,
    ) -> ExportResult:
        """
        Export tasks to the specified format.

        Args:
            tasks: List of task dictionaries
            format: Export format
            options: Export options

        Returns:
            ExportResult with file data or error
        """
        if options is None:
            options = ExportOptions(
                title="Task Export",
                filename_prefix="tasks",
                columns=self.DEFAULT_TASK_COLUMNS,
            )
        elif not options.columns:
            options.columns = self.DEFAULT_TASK_COLUMNS

        exporter = self.get_exporter(format, options)
        return exporter.export(tasks)

    def export_statistics(
        self,
        statistics: Dict[str, Any],
        format: ExportFormat = ExportFormat.PDF,
        options: Optional[ExportOptions] = None,
    ) -> ExportResult:
        """
        Export statistics report.

        Args:
            statistics: Statistics dictionary
            format: Export format
            options: Export options

        Returns:
            ExportResult with file data or error
        """
        if options is None:
            options = ExportOptions(
                title="Task Statistics Report",
                filename_prefix="statistics",
                include_charts=True,
            )

        # Flatten statistics into tabular format
        flat_data = []
        for key, value in statistics.items():
            if isinstance(value, dict):
                for sub_key, sub_value in value.items():
                    flat_data.append({
                        "Metric": f"{key} - {sub_key}",
                        "Value": sub_value,
                    })
            else:
                flat_data.append({
                    "Metric": key.replace("_", " ").title(),
                    "Value": value,
                })

        options.columns = [
            ExportColumn("Metric", "Metric", width=40),
            ExportColumn("Value", "Value", width=20),
        ]

        exporter = self.get_exporter(format, options)
        return exporter.export(flat_data)

    def save_to_file(
        self,
        result: ExportResult,
        directory: Optional[Path] = None
    ) -> Path:
        """
        Save export result to file.

        Args:
            result: Export result
            directory: Directory to save to (default: current directory)

        Returns:
            Path to saved file

        Raises:
            FileOperationError: If save fails
        """
        if not result.success:
            raise FileOperationError(
                message=f"Cannot save failed export: {result.error_message}"
            )

        directory = directory or Path.cwd()
        directory.mkdir(parents=True, exist_ok=True)

        file_path = directory / result.filename

        try:
            with open(file_path, 'wb') as f:
                f.write(result.file_data)

            logger.info(f"Export saved to: {file_path}")
            return file_path

        except Exception as e:
            raise FileOperationError(
                message=f"Failed to save export: {e}",
                file_path=str(file_path)
            )

    @property
    def supported_formats(self) -> List[str]:
        """Get list of supported export formats."""
        return [f.value for f in ExportFormat]
