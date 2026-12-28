package scoring

import "testing"

func TestCalculateFormulaAndClamp(t *testing.T) {
	f := Factors{
		R1PainSeverity:      5,
		R2MarketDemand:      4,
		R3WillingnessToPay:  5,
		R4RegulatoryUrgency: 5,
		R5CompetitionGap:    3,
		R6Feasibility:       4,
	}
	// (25*5 + 20*4 + 20*5 + 15*5 + 10*3 + 10*4) / 5 = (125+80+100+75+30+40)/5 = 90.0
	if got := f.Calculate(); got != 90.0 {
		t.Fatalf("expected 90.0, got %.2f", got)
	}

	// Out-of-bounds clamping: negative -> 0, >5 -> 5
	oob := Factors{R1PainSeverity: -3, R2MarketDemand: 9, R3WillingnessToPay: 5, R4RegulatoryUrgency: 5, R5CompetitionGap: 5, R6Feasibility: 5}
	c := oob.Clamp()
	if c.R1PainSeverity != 0 || c.R2MarketDemand != 5 {
		t.Fatalf("clamp failed: %+v", c)
	}
}

func TestApplyEvidenceCaps(t *testing.T) {
	raw := Factors{
		R1PainSeverity:      5,
		R2MarketDemand:      5,
		R3WillingnessToPay:  4,
		R4RegulatoryUrgency: 5,
		R5CompetitionGap:    4,
		R6Feasibility:       4,
	}
	capped := raw.ApplyEvidenceCaps(1, false, false)
	if capped.R1PainSeverity != 3.0 {
		t.Fatalf("expected R1 capped at 3.0 without hard_stat, got %.2f", capped.R1PainSeverity)
	}
	if capped.R2MarketDemand != 3.0 {
		t.Fatalf("expected R2 capped at 3.0 with 1 source, got %.2f", capped.R2MarketDemand)
	}
	if capped.R4RegulatoryUrgency != 2.0 {
		t.Fatalf("expected R4 capped at 2.0 without regulatory_trigger, got %.2f", capped.R4RegulatoryUrgency)
	}
}
