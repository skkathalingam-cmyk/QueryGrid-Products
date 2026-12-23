'use strict';

// Products in setup order. `id` is the folder name under Automation/* and the feature tag (@<id>);
// `key` is the property prefix in Config/apps.properties.
const PRODUCTS = [
  { id: 'installer', key: 'installer', name: 'QueryGrid Server Installer' },
  { id: 'admin-server-configurator', key: 'adminServerConfigurator', name: 'Admin Server Configurator' },
  { id: 'admin-server', key: 'adminServer', name: 'QueryGrid Admin Server' },
  { id: 'qgls', key: 'qgls', name: 'QueryGrid License Services' },
  { id: 'client', key: 'client', name: 'QueryGrid Client' },
];

function getProduct(id) {
  const product = PRODUCTS.find((p) => p.id === id);
  if (!product) throw new Error(`Unknown product "${id}". Expected one of: ${PRODUCTS.map((p) => p.id).join(', ')}`);
  return product;
}

module.exports = { PRODUCTS, getProduct };
