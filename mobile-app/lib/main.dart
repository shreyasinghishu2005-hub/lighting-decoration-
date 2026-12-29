import 'package:flutter/material.dart';
import 'screens/home_screen.dart';
import 'services/smartglow_api.dart';
import 'theme/smartglow_theme.dart';

void main() {
  // For Android emulator against local PC server use http://10.0.2.2:8000
  // For physical phone on SmartGlow Raspberry Pi Wi-Fi LAN use http://192.168.10.10:8000
  const apiUrl = String.fromEnvironment('SMARTGLOW_API_URL', defaultValue: 'http://10.0.2.2:8000');
  runApp(SmartGlowMobileApp(api: SmartGlowApiClient(baseUrl: apiUrl)));
}

class SmartGlowMobileApp extends StatelessWidget {
  const SmartGlowMobileApp({super.key, required this.api});
  final SmartGlowApiClient api;

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'SmartGlow Mobile',
      debugShowCheckedModeBanner: false,
      theme: buildSmartGlowTheme(),
      home: SmartGlowHomeScreen(api: api),
    );
  }
}
