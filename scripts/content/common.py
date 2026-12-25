def b(h_en, h_ar, body_en, body_ar, tags, src):
    return {"heading": {"en": h_en, "ar": h_ar}, "body": {"en": body_en, "ar": body_ar}, "tags": tags, "sourceId": src}

def rf(en, ar):
    return {"en": en, "ar": ar}
