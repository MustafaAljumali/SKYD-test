#!/bin/bash
# ══════════════════════════════════════════════════════════════════════════════
# ASFS — سكريبت التشغيل
# ══════════════════════════════════════════════════════════════════════════════

set -e

echo "╔══════════════════════════════════════════╗"
echo "║   ASFS — نظام الزراعة الذكية التكيفي    ║"
echo "╚══════════════════════════════════════════╝"
echo ""

# التحقق من وجود Docker
if ! command -v docker &> /dev/null; then
    echo "❌ خطأ: Docker غير مثبت. قم بتثبيته أولاً."
    exit 1
fi

if ! command -v docker compose &> /dev/null; then
    echo "❌ خطأ: Docker Compose غير مثبت."
    exit 1
fi

# التحقق من ملف .env
if [ ! -f ".env" ]; then
    echo "⚠️  ملف .env غير موجود. جاري إنشاؤه..."
    cp .env.example .env 2>/dev/null || true
    echo "📝 تأكد من إضافة GEMINI_API_KEY في ملف .env"
fi

# بناء وتشغيل
echo "🔨 جاري بناء المشروع..."
docker compose build --parallel

echo ""
echo "🚀 جاري تشغيل الخدمات..."
docker compose up -d

echo ""
echo "⏳ انتظار جهوزية الخدمات..."
sleep 5

# التحقق من الحالة
echo ""
echo "📊 حالة الخدمات:"
docker compose ps

echo ""
echo "✅ المشروع يعمل!"
echo ""
echo "   🌐 الواجهة الأمامية: http://localhost:3000"
echo "   📡 API الباكند:      http://localhost:8000"
echo "   📖 توثيق API:        http://localhost:8000/docs"
echo ""
echo "لإيقاف المشروع: docker compose down"
