import type { BranchDefinition } from '../core/types';

export const branches: BranchDefinition[] = [
  { name: 'Esquina Aurora', area: 'Barrio residencial', icon: '🏡', desc: 'Pequeña, cálida y llena de vecinos. Aquí aprenderás que una sonrisa vale más que un cartel.', cost: 0, factor: 1, demand: .23, rent: .35, gate: 0, rep: 0, palette: ['#e5cda5', '#eedcbd', '#85a9a1'] },
  { name: 'Paseo Central', area: 'Zona de oficinas', icon: '🏙️', desc: 'Las mañanas son frenéticas: los clientes valoran la velocidad más que cualquier otra cosa.', cost: 1500, factor: 2.1, demand: .31, rent: .9, gate: 26, rep: 70, palette: ['#e4bfad', '#efe1cf', '#8ba7b8'] },
  { name: 'Jardín Botánico', area: 'Parque verde', icon: '🌿', desc: 'Tardes lentas, bebidas especiales y clientes exigentes con el ambiente.', cost: 10000, factor: 3.8, demand: .33, rent: 2.2, gate: 65, rep: 74, palette: ['#cad9b8', '#e3e8cd', '#8baa87'] },
  { name: 'Distrito Creativo', area: 'Barrio artístico', icon: '🎨', desc: 'Estudiantes, artistas y mucho trabajo por temporada. El marketing importa.', cost: 45000, factor: 7, demand: .42, rent: 5.4, gate: 175, rep: 78, palette: ['#e2c5cf', '#f0ded1', '#b49ab3'] },
  { name: 'Skyline Reserve', area: 'Cafetería de autor', icon: '🌆', desc: 'Un imperio no termina al abrir la quinta sede: empieza el reto de mantener la calidad.', cost: 200000, factor: 13, demand: .45, rent: 14, gate: 430, rep: 82, palette: ['#c0d6d8', '#e7e3d7', '#8fa6ba'] },
];
