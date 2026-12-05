"""Textual screens for the LifeOS TUI."""

from .dashboard import DashboardScreen
from .detail import DetailScreen
from .form import FormScreen
from .records import RecordsScreen
from .system import HelpScreen, TokenRejectedScreen

__all__ = [
    "DashboardScreen",
    "RecordsScreen",
    "DetailScreen",
    "FormScreen",
    "HelpScreen",
    "TokenRejectedScreen",
]
