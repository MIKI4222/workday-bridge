# { "Depends": "py-genlayer:1jb45aa8ynh2a9c9xn3b7qqh8sm5q93hwfp7jqmwsfhh8jpz09h6" }

"""Consensus-backed shared workday search across GOV.UK holiday divisions."""

import datetime
import json
import re

from genlayer import TreeMap, gl, u64

FEED = "https://www.gov.uk/bank-holidays.json"
DIVISIONS = ("england-and-wales", "scotland", "northern-ireland")


def _json(value) -> str:
    return json.dumps(value, sort_keys=True, separators=(",", ":"))


def _date(value: str) -> datetime.date:
    if not isinstance(value, str) or not re.fullmatch(r"20[0-9]{2}-[0-9]{2}-[0-9]{2}", value):
        raise gl.vm.UserError("Expected a date in YYYY-MM-DD format between 2000 and 2099")
    try:
        return datetime.date.fromisoformat(value)
    except ValueError:
        raise gl.vm.UserError("Invalid calendar date") from None


def _collect(year: int) -> str:
    response = gl.nondet.web.get(FEED, headers={"Accept": "application/json"})
    if response.status != 200 or response.body is None or len(response.body) > 131072:
        raise gl.vm.UserError("GOV.UK feed unavailable or oversized")
    try:
        source = json.loads(response.body)
    except (ValueError, RecursionError):
        raise gl.vm.UserError("Invalid GOV.UK JSON") from None
    if not isinstance(source, dict):
        raise gl.vm.UserError("Invalid GOV.UK calendar")
    calendars = {}
    for division in DIVISIONS:
        item = source.get(division)
        if not isinstance(item, dict) or item.get("division") != division:
            raise gl.vm.UserError("Missing GOV.UK division")
        rows = item.get("events")
        if not isinstance(rows, list) or len(rows) > 512:
            raise gl.vm.UserError("Invalid GOV.UK event list")
        days = {}
        for row in rows:
            if not isinstance(row, dict):
                raise gl.vm.UserError("Invalid GOV.UK event")
            day = _date(row.get("date"))
            if day.year != year:
                continue
            name = row.get("title")
            if not isinstance(name, str) or not 1 <= len(name.strip()) <= 160:
                raise gl.vm.UserError("Invalid GOV.UK holiday title")
            days.setdefault(day.isoformat(), set()).add(" ".join(name.split()))
        if (
            not 5 <= len(days) <= 32
            or min(days) > f"{year}-01-07"
            or max(days) < f"{year}-12-25"
        ):
            raise gl.vm.UserError("Requested year lacks published coverage for all divisions")
        calendars[division] = {day: sorted(names) for day, names in days.items()}
    return _json(calendars)


class BankDayQuorum(gl.Contract):
    years: TreeMap[str, str]
    revisions: TreeMap[str, u64]

    def __init__(self):
        pass

    @gl.public.write
    def refresh_year(self, year: u64, expected_revision: u64) -> u64:
        if not 2000 <= year <= 2099:
            raise gl.vm.UserError("Year must be between 2000 and 2099")
        key = str(int(year))
        previous = self.revisions.get(key)
        revision = u64(0) if previous is None else previous
        if revision != expected_revision or revision == (1 << 64) - 1:
            raise gl.vm.UserError("Calendar revision mismatch or exhausted")

        def collect() -> str:
            return _collect(int(year))

        def validate(proposal: gl.vm.Result) -> bool:
            try:
                expected = collect()
            except gl.vm.UserError as error:
                return isinstance(proposal, gl.vm.UserError) and proposal.message == error.message
            return isinstance(proposal, gl.vm.Return) and proposal.calldata == expected

        self.years[key] = gl.vm.run_nondet_unsafe(collect, validate)
        next_revision = u64(int(revision) + 1)
        self.revisions[key] = next_revision
        return next_revision

    @gl.public.view
    def calendar_revision(self, year: u64) -> u64:
        revision = self.revisions.get(str(int(year)))
        return u64(0) if revision is None else revision

    @gl.public.view
    def next_common_day(self, start: str, divisions: list[str], max_days: u64) -> str:
        first = _date(start)
        if not 1 <= len(divisions) <= len(DIVISIONS) or len(set(divisions)) != len(divisions):
            raise gl.vm.UserError("Provide one or more unique divisions")
        if any(division not in DIVISIONS for division in divisions):
            raise gl.vm.UserError("Unknown GOV.UK division")
        if not 1 <= max_days <= 31:
            raise gl.vm.UserError("Search length must be between 1 and 31 days")
        if first + datetime.timedelta(days=int(max_days) - 1) > datetime.date(2099, 12, 31):
            raise gl.vm.UserError("Search exceeds the supported date range")
        result = {"status": "no_common_day", "date": None, "skipped": [], "revisions": {}}
        calendars = {}
        for offset in range(int(max_days)):
            day = first + datetime.timedelta(days=offset)
            iso = day.isoformat()
            if day.weekday() >= 5:
                result["skipped"].append({"date": iso, "weekend": True})
                continue
            key = str(day.year)
            if key not in calendars:
                raw = self.years.get(key)
                if raw is None:
                    result["status"] = "calendar_missing"
                    result["missing_year"] = day.year
                    result["blocked_date"] = iso
                    break
                calendars[key] = json.loads(raw)
                result["revisions"][key] = int(self.revisions[key])
            holidays = {name: calendars[key][name][iso] for name in sorted(divisions) if iso in calendars[key][name]}
            if not holidays:
                result["status"] = "found"
                result["date"] = iso
                break
            result["skipped"].append({"date": iso, "holidays": holidays})
        return _json(result)
