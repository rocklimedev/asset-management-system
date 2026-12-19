const device = (id, kind, rackId = null, name = id) => ({
  id, kind, name, rackId, areaId: 'floor', code: id, model: '', ip: '', mac: '', notes: '', x: 0, y: 0,
});
const link = (id, from, to, portId = null) => ({
  id, source: { deviceId: from, portId }, target: { deviceId: to, portId: null },
  kind: id.startsWith('access-') ? 'access' : 'uplink', status: 'active',
  verification: id === 'k4' ? 'assumed' : 'confirmed', medium: 'copper', cableCode: '', notes: '',
});

module.exports = {
  version: 2, settings: { unitsPerMeter: 100 }, dims: [],
  areas: ['floor', 'office'].map(id => ({ id, name: id === 'floor' ? 'Main Entry Gate' : id, parentId: null, notes: '', x: 0, y: 0 })),
  racks: [{ id: 'rack-UG', areaId: 'floor', name: 'Rack', notes: '', x: 0, y: 0 }],
  devices: [
    device('UG', 'switch', 'rack-UG'), device('SO', 'switch'), device('core', 'core'),
    device('SO_ACECAM', 'camera'), device('UG_MECAM1', 'camera'),
  ],
  ports: [1, 9].map(n => ({
    id: 'port-UG-' + n, deviceId: 'UG', label: 'Port ' + n, medium: 'copper', poe: true, notes: '',
  })),
  connections: [
    link('access-UG_MECAM1', 'UG', 'UG_MECAM1', 'port-UG-1'),
    link('access-SO_ACECAM', 'SO', 'SO_ACECAM'),
    link('k4', 'SO', 'UG'), link('k6', 'UG', 'core'),
  ],
};
