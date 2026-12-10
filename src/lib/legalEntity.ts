/**
 * Who stands behind Fenestio, in one place.
 *
 * Slovenian law (ZEPT, 4. člen) wants a service provider to say on the site itself who they are:
 * the firm, its seat, the registration and VAT numbers, where it is entered in the register, and a
 * way to reach them. The footer and the terms both read it from here, and each line is drawn only
 * when it is filled in, so nothing is ever shown as a guess.
 */
export const ENTITY = {
  name:    'TCE, d.o.o.',
  street:  '',            // ulica in hišna številka
  city:    '',            // poštna številka in kraj
  country: 'Slovenija',
  reg:     '',            // matična številka
  vat:     '',            // davčna / ID za DDV
  court:   '',            // vpis v sodni register (npr. Okrožno sodišče v Ljubljani)
  rep:     '',            // zakoniti zastopnik
  email:   'info@tce.si',
  phone:   '',
}

/** The identification as the footer prints it: only what is actually filled in. */
export function entityLines(sl: boolean): string[] {
  const seat = [ENTITY.street, ENTITY.city, ENTITY.country].filter(Boolean).join(', ')
  return [
    ENTITY.name,
    seat,
    ENTITY.reg && `${sl ? 'Matična številka' : 'Registration number'}: ${ENTITY.reg}`,
    ENTITY.vat && `${sl ? 'ID za DDV' : 'VAT number'}: ${ENTITY.vat}`,
    ENTITY.court && `${sl ? 'Vpis v register' : 'Registered at'}: ${ENTITY.court}`,
    ENTITY.rep && `${sl ? 'Zastopnik' : 'Represented by'}: ${ENTITY.rep}`,
    ENTITY.email,
    ENTITY.phone,
  ].filter(Boolean) as string[]
}
