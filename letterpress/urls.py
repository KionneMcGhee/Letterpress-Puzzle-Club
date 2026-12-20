from django.conf import settings
from django.urls import path
from django.views.static import serve
from . import views

urlpatterns = [
    path("", views.home),
    path("assets/<path:path>", serve, {"document_root": settings.BASE_DIR / "web"}),
    path("api/session", views.session),
    path("api/account/<str:action>", views.account),
    path("api/boards", views.catalog),
    path("api/boards/<int:pk>", views.manage),
    path("api/boards/<int:pk>/play", views.play),
    path("api/boards/<int:pk>/ranking", views.rankings),
]
