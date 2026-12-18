def compute_available_beds(capacity: int, occupancy: int) -> int:
    return max(0, capacity - occupancy)


def derive_shelter_status(capacity: int, occupancy: int) -> str:
    if occupancy >= capacity:
        return "FULL"
    if occupancy >= int(capacity * 0.85):
        return "NEAR_CAPACITY"
    return "OPEN"
