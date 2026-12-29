import 'package:flutter/material.dart';

class SmartGlowColors {
  static const Color nightBg = Color(0xFF07080A);
  static const Color surface = Color(0xFF101318);
  static const Color elevated = Color(0xFF171B22);
  static const Color border = Color(0x26FFD180);

  static const Color tungstenGlow = Color(0xFFFFD27D);
  static const Color amber = Color(0xFFF59E0B);
  static const Color copper = Color(0xFFEA580C);
  static const Color emerald = Color(0xFF10B981);
  static const Color crimson = Color(0xFFEF4444);

  static const Color textPrimary = Color(0xFFF6F3EC);
  static const Color textSecondary = Color(0xFFA8A296);
}

ThemeData buildSmartGlowTheme() {
  return ThemeData(
    brightness: Brightness.dark,
    scaffoldBackgroundColor: SmartGlowColors.nightBg,
    colorScheme: const ColorScheme.dark(
      primary: SmartGlowColors.amber,
      secondary: SmartGlowColors.tungstenGlow,
      surface: SmartGlowColors.surface,
      error: SmartGlowColors.crimson,
    ),
    cardTheme: CardThemeData(
      color: SmartGlowColors.elevated,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(14),
        side: const BorderSide(color: SmartGlowColors.border),
      ),
    ),
    appBarTheme: const AppBarTheme(
      backgroundColor: Color(0xE0090B0E),
      elevation: 0,
      titleTextStyle: TextStyle(
        color: SmartGlowColors.textPrimary,
        fontSize: 18,
        fontWeight: FontWeight.w700,
        letterSpacing: 0.6,
      ),
    ),
  );
}
