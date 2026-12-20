import { geometryOf, propertyType } from './dataset.js';
import { nativeGeometry } from './cad-core.js';

export function encodeRhino(rhino, objects, contents) {
  const doc = new rhino.File3dm();
  const settings = doc.settings();
  settings.modelUnitSystem = rhino.UnitSystem.Meters;
  const table = doc.objects();
  let count = 0;
  try {
    for (const object of objects.filter(item => item.type === 'Model')) {
      const dataset = contents.get(object.id);
      for (const element of dataset?.elements ?? []) {
        const properties = Object.entries(element.values).filter(([key]) =>
          propertyType(dataset.schema[key]) !== 'geometry');
        for (const [index, body] of [...geometryOf(dataset, element)].entries()) {
          const native = nativeGeometry(body);
          const converted = native instanceof rhino.Extrusion ? native.toBrep(true) : undefined;
          const geometry = native instanceof rhino.Extrusion ? converted : native;
          const attributes = new rhino.ObjectAttributes();
          try {
            if (!(geometry instanceof rhino.Curve || geometry instanceof rhino.Brep) || !geometry.isValid) {
              throw new Error('Cannot export exact geometry for ' + object.name + ' / ' + element.id);
            }
            attributes.name = object.name + ' / ' + element.id + ' / ' + (index + 1);
            attributes.setUserString('Archbook.ObjectId', object.id);
            attributes.setUserString('Archbook.ElementId', element.id);
            attributes.setUserString('Archbook.BodyIndex', String(index));
            for (const [key,value] of properties) {
              attributes.setUserString('Property.' + key, typeof value === 'string' ? value : JSON.stringify(value));
            }
            const result = table.add(geometry, attributes);
            if (!result || /^0{8}(?:-0{4}){3}-0{12}$/.test(result)) {
              throw new Error('Rhino could not save body ' + attributes.name);
            }
            count++;
          } finally {
            converted?.delete();
            attributes.delete();
          }
        }
      }
    }
    if (!count) throw new Error('There is no evaluated CAD geometry to export.');
    if (table.count !== count) throw new Error('The Rhino export object count is incomplete.');
    return { bytes:doc.toByteArray(), count };
  } finally {
    Object.getPrototypeOf(rhino.File3dmObjectTable.prototype).delete.call(table);
    settings.delete();
    doc.delete();
  }
}

