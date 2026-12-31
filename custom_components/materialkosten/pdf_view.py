"""Authenticated PDF download; generated on demand, never stored publicly."""
from copy import deepcopy
from aiohttp import web
try:
    from homeassistant.helpers.http import HomeAssistantView
except ImportError:  # Older supported Home Assistant versions.
    from homeassistant.components.http import HomeAssistantView

from .pdf_export import build_material_pdf, pdf_filename


class MaterialListPDFView(HomeAssistantView):
    url = "/api/materialkosten/projects/{project_id}/materials.pdf"
    name = "api:materialkosten:materials_pdf"
    requires_auth = True

    def __init__(self, manager):
        self.manager = manager

    async def get(self, request, project_id):
        manager = self.manager
        project = manager.projects().get(project_id)
        if project is None:
            raise web.HTTPNotFound(text="Der Auftrag existiert nicht mehr.")
        # Capture together before the first await so an edit cannot mix snapshots.
        project, items = deepcopy(project), deepcopy(manager.items(project_id))
        totals = {"material": manager.material_total(project_id),
                  "work": manager.work_total(project_id), "total": manager.project_total(project_id)}
        payload = await manager.hass.async_add_executor_job(
            build_material_pdf, project, items, totals, manager.hass.config.time_zone,
        )
        return web.Response(body=payload, content_type="application/pdf", headers={
            "Content-Disposition": f'attachment; filename="{pdf_filename(project)}"',
            "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
        })
