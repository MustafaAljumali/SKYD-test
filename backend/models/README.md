# نماذج YOLOv8

ضع ملف النموذج المدرّب هنا:

```
models/yolov8_crop_disease.pt
```

## تنزيل نموذج تجريبي
إذا لم يكن لديك نموذج خاص، يمكنك استخدام النموذج الافتراضي:
```bash
python -c "from ultralytics import YOLO; YOLO('yolov8n.pt')"
# ثم انسخه:
cp ~/.ultralytics/models/yolov8n.pt models/yolov8_crop_disease.pt
```

> **تنبيه:** النموذج الافتراضي ليس مدرّباً على أمراض المحاصيل. للنتائج الحقيقية استخدم نموذجاً مدرّباً على بيانات زراعية عراقية.
