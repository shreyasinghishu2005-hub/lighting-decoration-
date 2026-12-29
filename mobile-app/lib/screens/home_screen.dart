import 'package:flutter/material.dart';
import '../services/smartglow_api.dart';
import '../theme/smartglow_theme.dart';

class SmartGlowHomeScreen extends StatefulWidget {
  const SmartGlowHomeScreen({super.key, required this.api});
  final SmartGlowApiClient api;

  @override
  State<SmartGlowHomeScreen> createState() => _SmartGlowHomeScreenState();
}

class _SmartGlowHomeScreenState extends State<SmartGlowHomeScreen> {
  int _tabIndex = 0;
  bool _loading = true;
  String? _error;
  Map<String, dynamic> _overview = {};
  List<dynamic> _zones = [];
  List<dynamic> _scenes = [];
  List<dynamic> _schedules = [];
  double _sliderQty = 120;

  @override
  void initState() {
    super.initState();
    _refresh();
  }

  Future<void> _refresh() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final results = await Future.wait([
        widget.api.fetchOverview(),
        widget.api.fetchZones(),
        widget.api.fetchScenes(),
        widget.api.fetchSchedules(),
      ]);
      setState(() {
        _overview = results[0] as Map<String, dynamic>;
        _zones = results[1] as List<dynamic>;
        _scenes = results[2] as List<dynamic>;
        _schedules = results[3] as List<dynamic>;
        final selected = (_overview['selected_endpoint_ids'] as List<dynamic>?) ?? [];
        _sliderQty = selected.length.toDouble();
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _error = e.toString();
        _loading = false;
      });
    }
  }

  Future<void> _run(Future<void> Function() op) async {
    try {
      await op();
      await _refresh();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e.toString()), backgroundColor: SmartGlowColors.crimson),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final energy = (_overview['energy'] as Map<String, dynamic>?) ?? {};
    final runtime = (_overview['runtime'] as Map<String, dynamic>?) ?? {};
    final active = (energy['active_lights_count'] as int?) ?? 0;
    final installed = (energy['installed_lights_count'] as int?) ?? 200;
    final watts = (energy['total_watts'] as num?)?.round() ?? 0;
    final isEmergency = runtime['emergency_off'] == true;
    final ratio = installed > 0 ? (active / installed).clamp(0.0, 1.0) : 0.0;

    return Scaffold(
      appBar: AppBar(
        title: const Text('SMARTGLOW'),
        actions: [
          IconButton(icon: const Icon(Icons.refresh), onPressed: _refresh),
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: FilledButton.icon(
              style: FilledButton.styleFrom(backgroundColor: SmartGlowColors.crimson),
              onPressed: () => _run(widget.api.emergencyOff),
              icon: const Icon(Icons.warning_amber_rounded, size: 16),
              label: const Text('E-OFF'),
            ),
          ),
        ],
      ),
      body: Container(
        decoration: BoxDecoration(
          gradient: RadialGradient(
            center: const Alignment(0, -1.0),
            radius: 1.35,
            colors: [
              SmartGlowColors.amber.withValues(alpha: isEmergency ? 0.02 : 0.16 * ratio),
              SmartGlowColors.nightBg,
            ],
          ),
        ),
        child: _loading && _overview.isEmpty
            ? const Center(child: CircularProgressIndicator())
            : _error != null && _overview.isEmpty
                ? Center(
                    child: Padding(
                      padding: const EdgeInsets.all(24),
                      child: Text('Cannot reach server (${widget.api.baseUrl}):\n$_error',
                          textAlign: TextAlign.center),
                    ),
                  )
                : IndexedStack(
                    index: _tabIndex,
                    children: [
                      _buildDashboardTab(active, installed, watts, isEmergency, runtime),
                      _buildZonesTab(isEmergency),
                      _buildScenesTab(isEmergency),
                      _buildSchedulesTab(),
                    ],
                  ),
      ),
      bottomNavigationBar: NavigationBar(
        backgroundColor: SmartGlowColors.surface,
        selectedIndex: _tabIndex,
        onDestinationSelected: (idx) => setState(() => _tabIndex = idx),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.light_mode_outlined), label: 'Quantity'),
          NavigationDestination(icon: Icon(Icons.layers_outlined), label: 'Zones'),
          NavigationDestination(icon: Icon(Icons.auto_awesome_outlined), label: 'Modes'),
          NavigationDestination(icon: Icon(Icons.schedule_outlined), label: 'Schedule'),
        ],
      ),
    );
  }

  Widget _buildDashboardTab(int active, int installed, int watts, bool isEmergency, Map<String, dynamic> runtime) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('$active / $installed Lights Active · $watts W',
                    style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700, color: SmartGlowColors.tungstenGlow)),
                const SizedBox(height: 6),
                Text('Mode: ${isEmergency ? 'EMERGENCY STOP' : (runtime['active_mode'] ?? 'NORMAL')}',
                    style: const TextStyle(color: SmartGlowColors.textSecondary)),
                const SizedBox(height: 14),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    FilledButton(
                      onPressed: isEmergency ? null : () => _run(() => widget.api.masterControl('ALL_ON')),
                      child: const Text('All ON'),
                    ),
                    OutlinedButton(
                      onPressed: isEmergency ? null : () => _run(() => widget.api.masterControl('HALF_ON')),
                      child: const Text('50% ON'),
                    ),
                    OutlinedButton(
                      onPressed: () => _run(() => widget.api.masterControl('ALL_OFF')),
                      child: const Text('All OFF'),
                    ),
                    if (isEmergency)
                      FilledButton(
                        style: FilledButton.styleFrom(backgroundColor: SmartGlowColors.emerald),
                        onPressed: () => _run(() => widget.api.masterControl('CLEAR_EMERGENCY')),
                        child: const Text('Reset Emergency'),
                      ),
                  ],
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Quantity Controller: ${_sliderQty.round()} / $installed',
                    style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
                Slider(
                  min: 0,
                  max: installed.toDouble(),
                  value: _sliderQty.clamp(0, installed.toDouble()),
                  activeColor: SmartGlowColors.amber,
                  onChanged: (v) => setState(() => _sliderQty = v),
                ),
                Wrap(
                  spacing: 8,
                  children: [10, 20, 50, 100]
                      .where((n) => n <= installed)
                      .map((n) => ActionChip(
                            label: Text('$n'),
                            onPressed: isEmergency ? null : () => _run(() => widget.api.selectQuantity(n)),
                          ))
                      .toList(),
                ),
                const SizedBox(height: 10),
                SizedBox(
                  width: double.infinity,
                  child: FilledButton(
                    onPressed: isEmergency ? null : () => _run(() => widget.api.selectQuantity(_sliderQty.round())),
                    child: Text('Apply Exact ${_sliderQty.round()} Endpoints'),
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildZonesTab(bool isEmergency) {
    return ListView.builder(
      padding: const EdgeInsets.all(16),
      itemCount: _zones.length,
      itemBuilder: (context, idx) {
        final z = _zones[idx] as Map<String, dynamic>;
        final onCount = z['active_count'] as int? ?? 0;
        final instCount = z['installed_count'] as int? ?? 0;
        return Card(
          margin: const EdgeInsets.only(bottom: 10),
          child: ListTile(
            title: Text('${z['zone_id']} · ${z['name']}', style: const TextStyle(fontWeight: FontWeight.w600)),
            subtitle: Text('$onCount/$instCount ON · ${(z['power_watts'] as num?)?.round() ?? 0} W'),
            trailing: Switch(
              value: onCount > 0,
              activeThumbColor: SmartGlowColors.tungstenGlow,
              onChanged: isEmergency
                  ? null
                  : (val) => _run(() => widget.api.controlZone(z['zone_id'] as String, val ? 'ON' : 'OFF')),
            ),
          ),
        );
      },
    );
  }

  Widget _buildScenesTab(bool isEmergency) {
    final modes = _scenes.where((s) => s['category'] == 'MODE').toList();
    return ListView.builder(
      padding: const EdgeInsets.all(16),
      itemCount: modes.length,
      itemBuilder: (context, idx) {
        final s = modes[idx] as Map<String, dynamic>;
        final active = s['is_active'] == true;
        return Card(
          margin: const EdgeInsets.only(bottom: 10),
          child: ListTile(
            title: Text(s['name'] as String, style: const TextStyle(fontWeight: FontWeight.w600)),
            subtitle: Text(s['description'] as String? ?? ''),
            trailing: FilledButton(
              style: FilledButton.styleFrom(
                backgroundColor: active ? SmartGlowColors.emerald : SmartGlowColors.amber,
              ),
              onPressed: isEmergency ? null : () => _run(() => widget.api.activateScene(s['scene_code'] as String)),
              child: Text(active ? 'Active' : 'Apply'),
            ),
          ),
        );
      },
    );
  }

  Widget _buildSchedulesTab() {
    return ListView.builder(
      padding: const EdgeInsets.all(16),
      itemCount: _schedules.length,
      itemBuilder: (context, idx) {
        final sc = _schedules[idx] as Map<String, dynamic>;
        return Card(
          margin: const EdgeInsets.only(bottom: 10),
          child: ListTile(
            leading: Text(
              (sc['effective_time'] ?? sc['trigger_time'] ?? '--:--') as String,
              style: const TextStyle(fontWeight: FontWeight.w700, color: SmartGlowColors.tungstenGlow),
            ),
            title: Text(sc['name'] as String),
            subtitle: Text('${sc['schedule_type']} · Local RTC Offline Ready'),
            trailing: Icon(
              sc['is_enabled'] == true ? Icons.check_circle : Icons.pause_circle_outline,
              color: sc['is_enabled'] == true ? SmartGlowColors.emerald : SmartGlowColors.textSecondary,
            ),
          ),
        );
      },
    );
  }
}
