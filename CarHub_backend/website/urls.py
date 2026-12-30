from django.urls import path

from .views import staff_footer, website

urlpatterns = [
    path('', website),
    path('staff/footer/', staff_footer),
]
