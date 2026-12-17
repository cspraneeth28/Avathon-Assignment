import math
from .models import Location

EARTH_RADIUS_KM = 6371.0


def haversine_km(a: Location, b: Location) -> float:
    """Return great-circle distance in kilometers between two coordinates."""
    lat1, lon1 = math.radians(a.lat), math.radians(a.lng)
    lat2, lon2 = math.radians(b.lat), math.radians(b.lng)

    dlat = lat2 - lat1
    dlon = lon2 - lon1

    h = (
        math.sin(dlat / 2.0) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2.0) ** 2
    )
    return 2.0 * EARTH_RADIUS_KM * math.asin(math.sqrt(h))


def estimate_travel_mins(distance_km: float, speed_kmh: float) -> int:
    """Estimate travel time in whole minutes (minimum 1 min if distance > 0)."""
    if distance_km <= 0.0:
        return 0
    return max(1, math.ceil((distance_km / speed_kmh) * 60.0))


def format_minutes(mins: int) -> str:
    """Format minutes from midnight as HH:MM."""
    hours, rem = divmod(mins, 60)
    return f"{hours:02d}:{rem:02d}"
