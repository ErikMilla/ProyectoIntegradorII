import { describe, expect, it } from 'vitest';
import { esCelular, esDni, esDniORuc, soloDigitos } from './documentos';

describe('documentos', () => {
  it('el DNI tiene exactamente 8 dígitos', () => {
    expect(esDni('72229489')).toBe(true);
    expect(esDni('72229489sad')).toBe(false);
    expect(esDni('7222948')).toBe(false);
    expect(esDni('722294890')).toBe(false);
  });

  it('en el panel se acepta DNI de 8 o RUC de 11 dígitos', () => {
    expect(esDniORuc('72229489')).toBe(true);
    expect(esDniORuc('20123456789')).toBe(true);
    expect(esDniORuc('7222948912')).toBe(false);
  });

  it('el celular tiene 9 dígitos y empieza con 9', () => {
    expect(esCelular('936852147')).toBe(true);
    expect(esCelular('836852147')).toBe(false);
    expect(esCelular('93685214')).toBe(false);
  });

  it('soloDigitos quita letras y corta al máximo', () => {
    expect(soloDigitos('72229489sad', 8)).toBe('72229489');
    expect(soloDigitos('7 2-2a29489123', 8)).toBe('72229489');
  });
});
