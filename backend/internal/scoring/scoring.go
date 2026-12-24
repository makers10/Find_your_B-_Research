package scoring

import "math"

// Weights for the 6-factor opportunity model (sum = 100).
const (
	W1PainSeverity      = 25.0
	W2MarketDemand      = 20.0
	W3WillingnessToPay  = 20.0
	W4RegulatoryUrgency = 15.0
	W5CompetitionGap    = 10.0
	W6Feasibility       = 10.0
)

type Factors struct {
	R1PainSeverity      float64 `json:"r1_pain_severity"`
	R2MarketDemand      float64 `json:"r2_market_demand"`
	R3WillingnessToPay  float64 `json:"r3_willingness_to_pay"`
	R4RegulatoryUrgency float64 `json:"r4_regulatory_urgency"`
	R5CompetitionGap    float64 `json:"r5_competition_gap"`
	R6Feasibility       float64 `json:"r6_feasibility"`
}

func clamp05(v float64) float64 {
	if v < 0 {
		return 0
	}
	if v > 5 {
		return 5
	}
	return math.Round(v*100) / 100
}

// Clamp normalizes all factor ratings to [0, 5].
func (f Factors) Clamp() Factors {
	return Factors{
		R1PainSeverity:      clamp05(f.R1PainSeverity),
		R2MarketDemand:      clamp05(f.R2MarketDemand),
		R3WillingnessToPay:  clamp05(f.R3WillingnessToPay),
		R4RegulatoryUrgency: clamp05(f.R4RegulatoryUrgency),
		R5CompetitionGap:    clamp05(f.R5CompetitionGap),
		R6Feasibility:       clamp05(f.R6Feasibility),
	}
}

// ApplyEvidenceCaps prevents LLM score inflation when hard evidence is missing.
func (f Factors) ApplyEvidenceCaps(sourceCount int, hasHardStat, hasRegTrigger bool) Factors {
	c := f.Clamp()
	if !hasHardStat && c.R1PainSeverity > 3.0 {
		c.R1PainSeverity = 3.0
	}
	if sourceCount < 2 && c.R2MarketDemand > 3.0 {
		c.R2MarketDemand = 3.0
	}
	if !hasRegTrigger && c.R4RegulatoryUrgency > 2.0 {
		c.R4RegulatoryUrgency = 2.0
	}
	return c
}

// Calculate computes S = (sum_{i=1..6} W_i * R_i) / 5 on a 0..100 scale.
func (f Factors) Calculate() float64 {
	c := f.Clamp()
	weighted := W1PainSeverity*c.R1PainSeverity +
		W2MarketDemand*c.R2MarketDemand +
		W3WillingnessToPay*c.R3WillingnessToPay +
		W4RegulatoryUrgency*c.R4RegulatoryUrgency +
		W5CompetitionGap*c.R5CompetitionGap +
		W6Feasibility*c.R6Feasibility
	return math.Round((weighted/5.0)*100) / 100
}
