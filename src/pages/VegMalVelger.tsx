import { Fieldset, Paragraph, Radio, Textfield } from "@kv-designsystem/react";
import type { Veg } from "@/domain/vegadresse";
import { byttVegmaltype, type Vegmal, type Vegmaltype } from "@/domain/vegvalg";
import { VegVelger } from "./VegVelger";

const TYPETEKST: Record<Vegmaltype, string> = {
  eksisterende: "Eksisterende veg",
  ny: "Ny veg",
  hel: "Flytt hele vegen",
};

type Props = {
  // Brukes som navn på radiogruppen.
  id: string;
  // For eksempel navnet på vegen eller husnummeret, brukt i etikettene.
  beskrivelse: string;
  typer: Vegmaltype[];
  mal: Vegmal;
  tilKommunenummer: string;
  // Feilmelding for adressekoden til en ny veg, eller null.
  nyKodeFeil: (kode: string) => string | null;
  onEndre: (mal: Vegmal) => void;
};

// Velger hva adressene flyttes til: en eksisterende veg i til kommune, en ny veg med en adressekode
// som opprettes, eller (for hele vegen) samme adressekode.
export function VegMalVelger({
  id,
  beskrivelse,
  typer,
  mal,
  tilKommunenummer,
  nyKodeFeil,
  onEndre,
}: Props) {
  return (
    <>
      <Fieldset>
        <Fieldset.Legend>{`Mål for ${beskrivelse}`}</Fieldset.Legend>
        {typer.map((type) => (
          <Radio
            key={type}
            name={`vegmal-${id}`}
            value={type}
            label={TYPETEKST[type]}
            checked={mal.type === type}
            onChange={() => onEndre(byttVegmaltype(type))}
          />
        ))}
      </Fieldset>
      {mal.type === "eksisterende" && (
        <VegVelger
          key={tilKommunenummer}
          tilKommunenummer={tilKommunenummer}
          label={`Veg i til kommune for ${beskrivelse}`}
          valgt={mal.veg}
          onVelg={(veg: Veg | undefined) => onEndre({ type: "eksisterende", veg })}
        />
      )}
      {mal.type === "ny" && (
        <Textfield
          label={`Ny adressekode for ${beskrivelse}`}
          description="Vegen opprettes i til kommune med denne adressekoden."
          inputMode="numeric"
          value={mal.kode}
          error={nyKodeFeil(mal.kode) ?? undefined}
          onChange={(event) => onEndre({ type: "ny", kode: event.target.value })}
        />
      )}
      {mal.type === "hel" && (
        <Paragraph data-size="sm">
          Vegen flyttes til til kommune med samme adressekode. Adressene følger med uendret.
        </Paragraph>
      )}
    </>
  );
}
