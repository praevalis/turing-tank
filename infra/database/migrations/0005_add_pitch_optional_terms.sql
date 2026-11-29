-- Adds founder-provided optional term expectations to pitches.

ALTER TABLE turing_app.pitches
    ADD COLUMN equity_percentage numeric,
    ADD COLUMN valuation_terms text,
    ADD CONSTRAINT pitches_equity_percentage_range CHECK (
        equity_percentage IS NULL OR (equity_percentage >= 0 AND equity_percentage <= 100)
    );
