"""Persistent data manager for Materialkosten."""
from __future__ import annotations

from datetime import date, datetime, timezone
from decimal import Decimal, InvalidOperation
from math import isfinite
import re
from uuid import uuid4
from homeassistant.helpers.storage import Store


class MaterialManager:
    def __init__(self, hass):
        self.hass = hass
        self.store = Store(hass, 2, "materialkosten.data")
        self.data = {"projects": {}, "items": [], "materials": {}, "work": []}

    async def async_load(self):
        stored = await self.store.async_load()
        if stored:
            self.data = stored
            self.data.setdefault("projects", {})
            self.data.setdefault("items", [])
            self.data.setdefault("materials", {})
            self.data.setdefault("work", [])

    async def async_save(self):
        await self.store.async_save(self.data)
        self.hass.bus.async_fire("materialkosten_updated")

    async def async_setup_entry(self, entry):
        return None

    def projects(self):
        return self.data["projects"]

    def materials(self):
        return self.data["materials"]

    def items(self, project_id=None):
        items = self.data["items"]
        return [x for x in items if not project_id or x["project_id"] == project_id]

    def work(self, project_id=None):
        return [x for x in self.data["work"] if not project_id or x["project_id"] == project_id]

    def material_total(self, project_id):
        return round(sum(float(x["quantity"]) * float(x["unit_price"]) for x in self.items(project_id)), 2)

    def work_total(self, project_id):
        return round(sum(float(x["hours"]) * float(x["hourly_rate"]) for x in self.work(project_id)), 2)

    def project_total(self, project_id):
        return round(self.material_total(project_id) + self.work_total(project_id), 2)

    def total(self):
        return round(
            sum(float(x["quantity"]) * float(x["unit_price"]) for x in self.data["items"])
            + sum(float(x["hours"]) * float(x["hourly_rate"]) for x in self.data["work"]), 2
        )

    def require_editable(self, project_id):
        project = self.data["projects"].get(project_id)
        if project is None:
            raise ValueError("Der Auftrag existiert nicht mehr.")
        if project.get("status") == "abgeschlossen":
            raise ValueError("Der Auftrag ist abgeschlossen. Bitte zuerst den Status ändern.")
        return project

    def next_order_number(self):
        year = str(date.today().year)
        numbers = [int(match.group(1)) for p in self.projects().values()
                   if (match := re.fullmatch(re.escape(year) + r"-(\d+)", p.get("order_number", "")))]
        # Persist the counter so deleted orders do not cause number reuse.
        counters = self.data.get("order_counters", {})
        number = max([counters.get(year, 0), *numbers]) + 1
        self.data.setdefault("order_counters", {})[year] = number
        return f"{year}-{number:03d}"

    @staticmethod
    def time_range(start, end):
        if not all(isinstance(t, str) and re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", t) for t in (start, end)):
            raise ValueError("Bitte Von und Bis als gültige Uhrzeiten eingeben.")
        minutes = lambda t: int(t[:2]) * 60 + int(t[3:])
        duration = (minutes(end) - minutes(start)) % 1440
        if not duration:
            raise ValueError("Von und Bis dürfen nicht gleich sein.")
        return duration / 60

    async def add_project(self, name, customer="", note="", order_number="", status="offen"):
        order_number = order_number.strip() or self.next_order_number()
        pid = uuid4().hex
        self.data["projects"][pid] = {
            "id": pid, "name": name, "customer": customer, "note": note,
            "order_number": order_number, "status": status,
            "created": datetime.now().isoformat(), "completed": None
        }
        await self.async_save()
        return pid

    async def update_project(self, project_id, **changes):
        self.require_editable(project_id)
        project = self.data["projects"].get(project_id)
        if project is None:
            raise ValueError("Der Auftrag existiert nicht mehr.")
        if changes.keys() - {"name", "customer", "note", "order_number", "paid_amount", "payment_date", "payment_method"}:
            raise ValueError("Unbekanntes Auftragsfeld.")
        paid_cents = None
        if "paid_amount" in changes:
            value = changes.pop("paid_amount")
            try:
                amount = Decimal(str(value).strip() or "0")
                if not amount.is_finite() or not 0 <= amount <= Decimal("999999999999.99"):
                    raise InvalidOperation
                cents = amount * 100
                if cents != cents.to_integral_value():
                    raise InvalidOperation
                paid_cents = int(cents)
            except InvalidOperation as err:
                raise ValueError("Bitte einen gültigen, nicht negativen Zahlbetrag mit höchstens zwei Nachkommastellen eingeben.") from err
        if any(not isinstance(value, str) for value in changes.values()):
            raise ValueError("Auftragsfelder müssen Text enthalten.")
        if "payment_date" in changes:
            value = changes["payment_date"].strip()
            try:
                changes["payment_date"] = date.fromisoformat(value).isoformat() if value else ""
            except ValueError as err:
                raise ValueError("Bitte ein gültiges Zahlungsdatum eingeben.") from err
        if "payment_method" in changes:
            changes["payment_method"] = changes["payment_method"].strip()
            if len(changes["payment_method"]) > 200:
                raise ValueError("Die Zahlungsart darf höchstens 200 Zeichen enthalten.")
        if "name" in changes:
            changes["name"] = changes["name"].strip()
            if not changes["name"]:
                raise ValueError("Der Auftragsname darf nicht leer sein.")
        if paid_cents is not None:
            changes["paid_cents"] = paid_cents
        if not changes:
            return
        project.update(changes)
        await self.async_save()

    async def update_project_status(self, project_id, status):
        project = self.data["projects"].get(project_id)
        if not project:
            return
        project["status"] = status
        project["completed"] = datetime.now().isoformat() if status == "abgeschlossen" else None
        await self.async_save()

    async def remove_project(self, project_id):
        self.require_editable(project_id)
        self.data["projects"].pop(project_id, None)
        self.data["items"] = [x for x in self.data["items"] if x["project_id"] != project_id]
        self.data["work"] = [x for x in self.data["work"] if x["project_id"] != project_id]
        await self.async_save()

    async def add_item(self, project_id, material, quantity, unit, unit_price=0, note="", save_to_catalog=False):
        self.require_editable(project_id)
        material, unit = str(material).strip(), str(unit).strip()
        if unit_price is None or (isinstance(unit_price, str) and not unit_price.strip()):
            unit_price = 0
        quantity, unit_price = float(quantity), float(unit_price)
        if project_id not in self.data["projects"]:
            raise ValueError("Der Auftrag existiert nicht mehr.")
        if not material or not unit:
            raise ValueError("Materialname und Einheit sind erforderlich.")
        if not isfinite(quantity) or quantity <= 0 or not isfinite(unit_price) or unit_price < 0:
            raise ValueError("Menge muss positiv und Preis mindestens null sein.")
        if not isinstance(save_to_catalog, bool):
            raise ValueError("save_to_catalog muss ein boolescher Wert sein.")
        item = {
            "id": uuid4().hex, "project_id": project_id, "material": material,
            "quantity": float(quantity), "unit": unit, "unit_price": float(unit_price),
            "note": note, "date": date.today().isoformat(),
            "booked_at": datetime.now(timezone.utc).isoformat(),
        }
        self.data["items"].append(item)
        if save_to_catalog and not any(
            m["name"].strip().casefold() == material.casefold()
            and m["unit"].strip().casefold() == unit.casefold()
            for m in self.data["materials"].values()
        ):
            mid = uuid4().hex
            self.data["materials"][mid] = {
                "id": mid, "name": material, "unit": unit, "unit_price": unit_price
            }
        # Position and optional catalog entry are persisted together.
        await self.async_save()
        return item

    async def update_item(self, item_id, **changes):
        item = next((x for x in self.data["items"] if x["id"] == item_id), None)
        if item is None:
            raise ValueError("Die Materialposition existiert nicht mehr.")
        self.require_editable(item["project_id"])
        if changes.keys() - {"material", "quantity", "unit", "unit_price", "note"}:
            raise ValueError("Unbekanntes Materialfeld.")
        for key in ("material", "unit", "note"):
            if key in changes:
                if not isinstance(changes[key], str):
                    raise ValueError("Materialfelder müssen Text enthalten.")
                if key != "note":
                    changes[key] = changes[key].strip()
                    if not changes[key]:
                        raise ValueError("Materialname und Einheit sind erforderlich.")
        for key in ("quantity", "unit_price"):
            if key in changes:
                value = changes[key]
                if key == "unit_price" and (value is None or isinstance(value, str) and not value.strip()):
                    value = 0
                try:
                    value = float(value)
                except (ValueError, TypeError) as err:
                    raise ValueError("Menge und Preis müssen gültige Zahlen sein.") from err
                if not isfinite(value) or value < 0 or key == "quantity" and value == 0:
                    raise ValueError("Menge muss positiv und Preis mindestens null sein.")
                changes[key] = value
        if changes:
            item.update(changes)
            await self.async_save()

    async def remove_item(self, item_id):
        item = next((x for x in self.data["items"] if x["id"] == item_id), None)
        if item is not None:
            self.require_editable(item["project_id"])
        self.data["items"] = [x for x in self.data["items"] if x["id"] != item_id]
        await self.async_save()

    async def add_material(self, name, unit="Stk.", unit_price=0):
        mid = uuid4().hex
        self.data["materials"][mid] = {
            "id": mid, "name": name, "unit": unit, "unit_price": float(unit_price)
        }
        await self.async_save()
        return mid

    async def remove_material(self, material_id):
        self.data["materials"].pop(material_id, None)
        await self.async_save()

    async def add_work(self, project_id, work_date, description, hours=None, hourly_rate=0, start_time=None, end_time=None):
        self.require_editable(project_id)
        if start_time is not None or end_time is not None:
            hours = self.time_range(start_time, end_time)
        hours, hourly_rate = float(hours), float(hourly_rate)
        if not isfinite(hours) or hours <= 0 or not isfinite(hourly_rate) or hourly_rate < 0:
            raise ValueError("Dauer muss positiv und Stundensatz mindestens null sein.")
        item = {
            "id": uuid4().hex,
            "project_id": project_id,
            "date": work_date or date.today().isoformat(),
            "description": description,
            "hours": float(hours),
            "hourly_rate": float(hourly_rate),
            "booked_at": datetime.now(timezone.utc).isoformat(),
        }
        if start_time is not None:
            item.update(start_time=start_time, end_time=end_time)
        self.data["work"].append(item)
        await self.async_save()
        return item

    async def update_work(self, work_id, **changes):
        work = next((x for x in self.data["work"] if x["id"] == work_id), None)
        if work is None:
            raise ValueError("Die Arbeitszeitposition existiert nicht mehr.")
        self.require_editable(work["project_id"])
        if changes.keys() - {"date", "description", "hours", "hourly_rate", "start_time", "end_time"}:
            raise ValueError("Unbekanntes Arbeitszeitfeld.")
        if "start_time" in changes or "end_time" in changes:
            start = changes.get("start_time", work.get("start_time"))
            end = changes.get("end_time", work.get("end_time"))
            changes.update(start_time=start, end_time=end, hours=self.time_range(start, end))
        elif "hours" in changes and work.get("start_time"):
            raise ValueError("Bitte Von und Bis statt Stunden ändern.")
        for key in ("date", "description"):
            if key in changes:
                if not isinstance(changes[key], str):
                    raise ValueError("Datum und Tätigkeit müssen Text enthalten.")
                if key == "description":
                    changes[key] = changes[key].strip()
                    if not changes[key]:
                        raise ValueError("Eine Tätigkeit ist erforderlich.")
                elif changes[key]:
                    changes[key] = date.fromisoformat(changes[key]).isoformat()
        for key in ("hours", "hourly_rate"):
            if key in changes:
                try:
                    value = float(changes[key])
                except (ValueError, TypeError) as err:
                    raise ValueError("Stunden und Stundensatz müssen gültige Zahlen sein.") from err
                if not isfinite(value) or value < 0 or key == "hours" and value == 0:
                    raise ValueError("Stunden müssen positiv und Stundensatz mindestens null sein.")
                changes[key] = value
        if changes:
            work.update(changes)
            await self.async_save()

    async def remove_work(self, work_id):
        work = next((x for x in self.data["work"] if x["id"] == work_id), None)
        if work is not None:
            self.require_editable(work["project_id"])
        self.data["work"] = [x for x in self.data["work"] if x["id"] != work_id]
        await self.async_save()
