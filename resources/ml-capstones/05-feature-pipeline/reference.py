def point_in_time(events, requests):
    result = []
    for request in requests:
        valid = [event for event in events if event["entity"] == request["entity"]
                 and event["event_time"] <= request["as_of"]
                 and event["available_at"] <= request["as_of"]]
        latest = max(valid, key=lambda event: (event["event_time"], event["available_at"])) if valid else None
        result.append(latest["value"] if latest else None)
    return result
