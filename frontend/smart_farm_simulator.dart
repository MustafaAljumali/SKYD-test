import 'dart:async';
import 'dart:math';

/// Data Model representing an agricultural sector (Zone).
class Zone {
  final int id;
  final String nameAr;
  final String nameEn;
  final int total;
  int healthy;
  int infected;
  int dead;
  double moisture;
  double temp;
  bool irrigation;

  Zone({
    required this.id,
    required this.nameAr,
    required this.nameEn,
    required this.total,
    required this.healthy,
    required this.infected,
    required this.dead,
    required this.moisture,
    required this.temp,
    required this.irrigation,
  });

  Zone copyWith({
    int? id,
    String? nameAr,
    String? nameEn,
    int? total,
    int? healthy,
    int? infected,
    int? dead,
    double? moisture,
    double? temp,
    bool? irrigation,
  }) {
    return Zone(
      id: id ?? this.id,
      nameAr: nameAr ?? this.nameAr,
      nameEn: nameEn ?? this.nameEn,
      total: total ?? this.total,
      healthy: healthy ?? this.healthy,
      infected: infected ?? this.infected,
      dead: dead ?? this.dead,
      moisture: moisture ?? this.moisture,
      temp: temp ?? this.temp,
      irrigation: irrigation ?? this.irrigation,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'nameAr': nameAr,
    'nameEn': nameEn,
    'total': total,
    'healthy': healthy,
    'infected': infected,
    'dead': dead,
    'moisture': moisture,
    'temp': temp,
    'irrigation': irrigation,
  };
}

/// Simulation Log message representation.
class SimLog {
  final String msg;
  final String color;
  final String timestamp;

  SimLog({
    required this.msg,
    required this.color,
    required this.timestamp,
  });

  Map<String, dynamic> toJson() => {
    'msg': msg,
    'color': color,
    'timestamp': timestamp,
  };
}

/// The Portable Smart Farm Simulator Engine for ASFS Global.
/// Easily used in Flutter as a Controller, ChangeNotifier, or BLoC.
class SmartFarmSimulator {
  final _random = Random();
  Timer? _timer;

  // Simulation State Variables
  int tick = 0;
  int day = 1;
  int hour = 6;
  double temp = 28.0;
  double humidity = 58.0;
  double wind = 8.0;
  double solar = 600.0;
  double rain = 0.0;
  double soilMoisture = 65.0;
  double soilPH = 6.8;

  List<Zone> zones = [
    Zone(id: 0, nameAr: 'الشمالية', nameEn: 'North', total: 40, healthy: 37, infected: 3, dead: 0, moisture: 62.0, temp: 27.0, irrigation: false),
    Zone(id: 1, nameAr: 'الغربية', nameEn: 'West', total: 35, healthy: 30, infected: 5, dead: 0, moisture: 48.0, temp: 30.0, irrigation: true),
    Zone(id: 2, nameAr: 'الشرقية', nameEn: 'East', total: 30, healthy: 28, infected: 2, dead: 0, moisture: 72.0, temp: 27.0, irrigation: false),
    Zone(id: 3, nameAr: 'الجنوبية', nameEn: 'South', total: 25, healthy: 22, infected: 3, dead: 0, moisture: 55.0, temp: 32.0, irrigation: false),
    Zone(id: 4, nameAr: 'الوسطى', nameEn: 'Central', total: 20, healthy: 19, infected: 1, dead: 0, moisture: 66.0, temp: 28.0, irrigation: false),
  ];

  List<SimLog> logs = [];

  // Stream controller to notify listeners of state changes
  final _stateController = StreamController<SmartFarmSimulator>.broadcast();
  Stream<SmartFarmSimulator> get stateStream => _stateController.stream;

  /// Starts the running simulation loop
  void start({Duration interval = const Duration(seconds: 3)}) {
    _timer?.cancel();
    _timer = Timer.periodic(interval, (timer) {
      step();
    });
  }

  /// Stops the active simulation loop
  void stop() {
    _timer?.cancel();
    _timer = null;
  }

  /// Steps the simulation engine forward by one hour (1 cycle)
  void step() {
    tick++;
    hour = (hour + 1) % 24;
    if (hour == 0) {
      day++;
    }

    // Modern seasonal climate shifts
    final seasonOffsets = [0, 10, 5, -10];
    final seasonOffset = seasonOffsets[(day ~/ 90) % 4];

    // Math formulas matching useSimulation.ts
    temp = 25.0 + seasonOffset + 8.0 * sin((hour - 6) * pi / 12.0) + (_random.nextDouble() - 0.5) * 3.0;
    humidity = (55.0 + 18.0 * sin((hour - 14) * pi / 12.0) + (_random.nextDouble() - 0.5) * 5.0).clamp(20.0, 98.0);
    wind = 5.0 + _random.nextDouble() * 15.0;

    if (hour >= 6 && hour <= 18) {
      solar = (750.0 * sin((hour - 6) * pi / 12.0) + _random.nextDouble() * 50.0).clamp(0.0, double.infinity);
    } else {
      solar = _random.nextDouble() * 10.0;
    }

    // Step zones
    for (var z in zones) {
      if (z.irrigation) {
        z.moisture = (z.moisture + 2.5).clamp(0.0, 100.0);
        if (z.moisture > 65.0) {
          z.irrigation = false;
        }
      } else {
        z.moisture = (z.moisture - _random.nextDouble() * 0.6).clamp(5.0, 100.0);
        if (z.moisture < 30.0 && z.healthy > 1) {
          z.irrigation = true;
        }
      }

      // Disease spreading dynamics
      double diseaseMultiplier = (temp > 32.0 ? 1.5 : 1.0) * (humidity > 70.0 ? 1.3 : 1.0);
      if (_random.nextDouble() < (0.02 * diseaseMultiplier) && z.healthy > 0 && z.infected > 0) {
        z.healthy--;
        z.infected++;
      }

      // Local temperature variance
      z.temp = temp + (_random.nextDouble() - 0.5) * 3.0;
    }

    // Recalculate global soil moisture average
    double totalMoisture = zones.fold(0.0, (sum, z) => sum + z.moisture);
    soilMoisture = totalMoisture / zones.length;

    // Create log message every 3 cycles
    if (tick % 3 == 0) {
      final now = DateTime.now();
      final ts = "${now.hour.toString().padLeft(2, '0')}:${now.minute.toString().padLeft(2, '0')}";
      logs.insert(
        0,
        SimLog(
          msg: "$ts - ${temp.toStringAsFixed(1)}°C | ${humidity.toStringAsFixed(0)}% | ${soilMoisture.toStringAsFixed(0)}%",
          color: '#059669',
          timestamp: ts,
        ),
      );
      if (logs.length > 50) {
        logs.removeLast();
      }
    }

    // Push state update to observers
    _stateController.add(this);
  }

  /// AI Treatment / Curing action for a custom Zone
  void treatZone(int zoneId) {
    for (var z in zones) {
      if (z.id == zoneId) {
        int cured = (z.infected * 0.6).round();
        z.healthy += cured;
        z.infected -= cured;
        break;
      }
    }
    _stateController.add(this);
  }

  /// Toggle manual Irrigation override status for a zone
  void toggleIrrigation(int zoneId) {
    for (var z in zones) {
      if (z.id == zoneId) {
        z.irrigation = !z.irrigation;
        break;
      }
    }
    _stateController.add(this);
  }

  /// Clean up resources
  void dispose() {
    _timer?.cancel();
    _stateController.close();
  }
}
