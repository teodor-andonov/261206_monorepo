export function supports(cad, depth, fileRef) {
  return [20, 170].map((x, index) => {
    const id = 'support-' + (index + 1);
    return {
      id, name: 'Support ' + (index + 1), type: 'support',
      shape: cad.Box(12, 110, depth).translate([x, 20, -depth]),
      depth,
      finish: 'anodised',
      classification: { tags: index === 0 ? ['north', 'primary'] : ['south', 'primary'] },
      provenance: { file: fileRef('supports.js'), function: 'supports' },
    };
  });
}
