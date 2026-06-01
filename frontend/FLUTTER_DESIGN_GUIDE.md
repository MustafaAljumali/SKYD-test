# ASFS Global: Flutter Implementation Guide

This guide describes how to replicate the **ASFS Global** design system in Flutter for mobile development.

---

## 1. Color System
Define these as static constants in a central `AppColors` class.

```dart
import 'package:flutter/material.dart';

class AppColors {
  // Agricultural Forest Palette
  static const Color forest50 = Color(0xFFF0FDF4);   // App Background
  static const Color forest100 = Color(0xFFDCFCE7);  // Secondary BG
  static const Color forest200 = Color(0xFFBBF7D0);  // Border Subdued
  static const Color forest600 = Color(0xFF16A34A);  // Primary Brand
  static const Color forest700 = Color(0xFF15803D);  // Icons / Active Text
  static const Color forest800 = Color(0xFF166534);  // Headings
  static const Color forest900 = Color(0xFF14532D);  // Overlay / High Contrast

  // Neutral Slate Palette
  static const Color slate50 = Color(0xFFF8FAFC);
  static const Color slate200 = Color(0xFFE2E8F0);
  static const Color slate500 = Color(0xFF64748B);
  static const Color slate900 = Color(0xFF0F172A);
}
```

---

## 2. Master Icon Component
This is the core brand element for ASFS Global.

```dart
Widget masterIcon() {
  return Stack(
    alignment: Alignment.center,
    children: [
      // Glow Effect
      Container(
        width: 48,
        height: 48,
        decoration: BoxDecoration(
          color: AppColors.forest600.withOpacity(0.2),
          shape: BoxShape.circle,
        ),
      ),
      // Base Icon
      Container(
        padding: EdgeInsets.all(8),
        decoration: BoxDecoration(
          gradient: LinearGradient(
            colors: [AppColors.forest600, AppColors.forest800],
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
          ),
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: AppColors.forest100.withOpacity(0.5)),
          boxShadow: [
            BoxShadow(
              color: AppColors.forest900.withOpacity(0.2),
              blurRadius: 10,
              offset: Offset(0, 4),
            )
          ],
        ),
        child: Icon(Icons.leaf, color: Colors.white, size: 32),
      ),
    ],
  );
}
```

---

## 3. Typography
Use the `Inter` font package from Google Fonts.

```dart
TextTheme appTextTheme = TextTheme(
  displayLarge: TextStyle(
    fontFamily: 'Inter',
    fontWeight: FontWeight.bold,
    fontSize: 24,
    color: AppColors.slate900,
    letterSpacing: -0.5,
  ),
  labelSmall: TextStyle(
    fontFamily: 'Inter',
    fontWeight: FontWeight.bold,
    fontSize: 10,
    letterSpacing: 1.2,
    color: AppColors.slate500,
  ),
);
```

---

## 4. Key UI Patterns

### Navigation Drawer
- **Background**: `Colors.white`
- **Active State**: `BoxDecoration(color: AppColors.forest50, border: Border(right: BorderSide(color: AppColors.forest600, width: 4)))`

### Floating Dock (Bottom Navigation)
Use a custom `Positioned` widget for the "Dock" look rather than a standard `BottomNavigationBar`.

```dart
Container(
  margin: EdgeInsets.all(16),
  padding: EdgeInsets.symmetric(horizontal: 12, vertical: 8),
  decoration: BoxDecoration(
    color: Colors.white.withOpacity(0.8),
    borderRadius: BorderRadius.circular(20),
    border: Border.all(color: AppColors.slate200),
    boxShadow: [
      BoxShadow(color: Colors.black12, blurRadius: 20, offset: Offset(0, 10))
    ],
  ),
  child: Row(...)
)
```

---

## 5. Data Model Mapping
The Flutter team should define these classes to match the server payload precisely:

```dart
class Zone {
  final int id;
  final String nameAr;
  final String nameEn;
  final int total;
  final int healthy;
  final int infected;
  final double moisture;
  final bool irrigation;
  // ... constructor and fromJson
}
```
