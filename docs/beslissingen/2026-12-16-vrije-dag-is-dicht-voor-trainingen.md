# Een vrije dag die je zelf instelt is dicht voor trainingen

Datum: 2026-12-16
Status: aangenomen door de coördinator, niet van de eigenaar (de eigenaar kan het terugdraaien)

## Besluit

Een vrije dag die de eigenaar zelf instelt (`leavePeriods`, soort `free_days`) is voor het inplannen van trainingen dicht, net als een vakantie. De planner mag er hoogstens een wandeling voorstellen, via de leave-stap en met Akkoord.

## Reden

De eigenaar zette Eerste Kerstdag zelf als vrije dag en kreeg er toch Upper B en een verschoven rustige duurloop. Het model zei "extra tijd, mag een wandeling" (`src/models/leave.ts`), maar wie een dag vrij zet bedoelt: geen training. Zonder dit besluit lekt de dag bij het inplannen van het krachtblok en bij de reparatie van de weekcontrole.

Gevolg voor een volle week: er is een dag minder om uit te kiezen. Wat het nu doet (onderzocht in `src/engine/weekReconciliation.ts`): een krachtrij die al op de vrije dag staat zoekt een andere dag. Is er geen dag, dan probeert het blok een training met lage doelwaarde af te geven, als voorstel met Akkoord. Lukt ook dat niet, dan meldt het voorstel "geen dag voor nog een krachttraining" en blijft alles staan. Er valt nooit stil een rij weg.

## Alternatieven

Vrije dagen blijven open voor trainingen: de fout van de eigenaar blijft. Een instelling per vrije dag: meer keuzes terwijl het advies duidelijk is.

## Bron

De eigen back-up van de eigenaar (I-463), een gesprek met de coördinator, de review van Warden. Geen persoonsgegevens.

## Vervangt

Niets.

## Terugdraaien

Haal `|| kind === 'free'` uit `isBlockedDay` in `src/engine/weekValidator.ts` en laat `setPlanLeave` in `src/engine/leave.ts` vrije dagen weg (filter op soort `free`). De tests in `src/engine/vrijeDagInplannen.test.ts` laten zien wat dan weer open gaat.
