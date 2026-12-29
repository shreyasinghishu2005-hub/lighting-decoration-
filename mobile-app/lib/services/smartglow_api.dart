import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:web_socket_channel/web_socket_channel.dart';

/// REST + WebSocket client connecting Flutter mobile app to the Raspberry Pi 5 server.
class SmartGlowApiClient {
  SmartGlowApiClient({this.baseUrl = 'http://192.168.10.10:8000'});

  String baseUrl;

  Uri _uri(String path) => Uri.parse('$baseUrl$path');

  WebSocketChannel connectLiveStream() {
    final wsUrl = baseUrl.replaceFirst('http', 'ws');
    return WebSocketChannel.connect(Uri.parse('$wsUrl/ws/live'));
  }

  Future<Map<String, dynamic>> fetchOverview() async {
    final res = await http.get(_uri('/api/overview'));
    _assertOk(res);
    return jsonDecode(res.body) as Map<String, dynamic>;
  }

  Future<List<dynamic>> fetchZones() async {
    final res = await http.get(_uri('/api/zones'));
    _assertOk(res);
    return (jsonDecode(res.body)['zones'] as List<dynamic>?) ?? [];
  }

  Future<List<dynamic>> fetchScenes() async {
    final res = await http.get(_uri('/api/scenes'));
    _assertOk(res);
    return (jsonDecode(res.body)['scenes'] as List<dynamic>?) ?? [];
  }

  Future<List<dynamic>> fetchSchedules() async {
    final res = await http.get(_uri('/api/schedules'));
    _assertOk(res);
    return (jsonDecode(res.body)['schedules'] as List<dynamic>?) ?? [];
  }

  Future<void> masterControl(String action, {int? installedCapacity}) async {
    final res = await http.post(
      _uri('/api/master/control'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({
        'action': action,
        if (installedCapacity != null) 'installed_capacity': installedCapacity,
      }),
    );
    _assertOk(res);
  }

  Future<void> emergencyOff() async {
    final res = await http.post(_uri('/api/master/emergency-off'));
    _assertOk(res);
  }

  Future<void> selectQuantity(int quantity, {String method = 'ZONE_WISE'}) async {
    final res = await http.post(
      _uri('/api/quantity/select'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'quantity': quantity, 'method': method}),
    );
    _assertOk(res);
  }

  Future<void> controlZone(String zoneId, String action) async {
    final res = await http.post(
      _uri('/api/zones/control'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'zone_id': zoneId, 'action': action}),
    );
    _assertOk(res);
  }

  Future<void> activateScene(String sceneCode) async {
    final res = await http.post(
      _uri('/api/scenes/activate'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'scene_code': sceneCode, 'apply_to_selected_only': true}),
    );
    _assertOk(res);
  }

  void _assertOk(http.Response res) {
    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw Exception('SmartGlow API error ${res.statusCode}: ${res.body}');
    }
  }
}
