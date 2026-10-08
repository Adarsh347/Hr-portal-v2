from django.contrib import admin

from .models import Estimate, EstimateItem, EstimateRequest


admin.site.register(Estimate)
admin.site.register(EstimateItem)
admin.site.register(EstimateRequest)
