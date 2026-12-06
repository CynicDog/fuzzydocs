-- KMFIN01: 재무(SQL Server): 총계정원장, IFRS 17, Solvency II 보고, 재보험, 자산운용
-- 2025-12-31 데이터베이스 관리팀에서 SQL Server Management Studio, Script Table as CREATE로 추출. 컬럼 주석은 데이터 사전의 업무 용어.

CREATE SCHEMA [gl];
GO

CREATE TABLE [gl].[account] (
    [account_code] CHAR(4) NOT NULL,
    [account_name] NVARCHAR(120) NULL,
    [account_class] NVARCHAR(20) NULL,
    [ifrs_line] NVARCHAR(80) NULL,
    CONSTRAINT [PK_gl_account] PRIMARY KEY ([account_code])
);
GO
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'계정코드', @level0type = N'SCHEMA', @level0name = N'gl', @level1type = N'TABLE', @level1name = N'account', @level2type = N'COLUMN', @level2name = N'account_code';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'계정과목명', @level0type = N'SCHEMA', @level0name = N'gl', @level1type = N'TABLE', @level1name = N'account', @level2type = N'COLUMN', @level2name = N'account_name';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'계정분류', @level0type = N'SCHEMA', @level0name = N'gl', @level1type = N'TABLE', @level1name = N'account', @level2type = N'COLUMN', @level2name = N'account_class';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'재무제표항목', @level0type = N'SCHEMA', @level0name = N'gl', @level1type = N'TABLE', @level1name = N'account', @level2type = N'COLUMN', @level2name = N'ifrs_line';
GO

CREATE TABLE [gl].[journal_header] (
    [journal_id] BIGINT NOT NULL,
    [posting_date] DATE NULL,
    [fiscal_period] CHAR(7) NULL,
    [source_system] NVARCHAR(10) NULL,
    [description] NVARCHAR(200) NULL,
    CONSTRAINT [PK_gl_journal_header] PRIMARY KEY ([journal_id])
);
GO
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'전표번호', @level0type = N'SCHEMA', @level0name = N'gl', @level1type = N'TABLE', @level1name = N'journal_header', @level2type = N'COLUMN', @level2name = N'journal_id';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'전기일자', @level0type = N'SCHEMA', @level0name = N'gl', @level1type = N'TABLE', @level1name = N'journal_header', @level2type = N'COLUMN', @level2name = N'posting_date';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'회계기간', @level0type = N'SCHEMA', @level0name = N'gl', @level1type = N'TABLE', @level1name = N'journal_header', @level2type = N'COLUMN', @level2name = N'fiscal_period';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'원천시스템', @level0type = N'SCHEMA', @level0name = N'gl', @level1type = N'TABLE', @level1name = N'journal_header', @level2type = N'COLUMN', @level2name = N'source_system';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'내용(적요)', @level0type = N'SCHEMA', @level0name = N'gl', @level1type = N'TABLE', @level1name = N'journal_header', @level2type = N'COLUMN', @level2name = N'description';
GO

CREATE TABLE [gl].[journal_line] (
    [journal_id] BIGINT NOT NULL,
    [line_no] INT NOT NULL,
    [account_code] CHAR(4) NULL,
    [portfolio_code] CHAR(3) NULL,
    [debit_amount] DECIMAL(18,2) NULL,
    [credit_amount] DECIMAL(18,2) NULL,
    [currency_code] CHAR(3) NULL,
    CONSTRAINT [PK_gl_journal_line] PRIMARY KEY ([journal_id], [line_no])
);
GO
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'전표번호', @level0type = N'SCHEMA', @level0name = N'gl', @level1type = N'TABLE', @level1name = N'journal_line', @level2type = N'COLUMN', @level2name = N'journal_id';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'행번호', @level0type = N'SCHEMA', @level0name = N'gl', @level1type = N'TABLE', @level1name = N'journal_line', @level2type = N'COLUMN', @level2name = N'line_no';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'계정코드', @level0type = N'SCHEMA', @level0name = N'gl', @level1type = N'TABLE', @level1name = N'journal_line', @level2type = N'COLUMN', @level2name = N'account_code';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'보종코드', @level0type = N'SCHEMA', @level0name = N'gl', @level1type = N'TABLE', @level1name = N'journal_line', @level2type = N'COLUMN', @level2name = N'portfolio_code';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'차변금액', @level0type = N'SCHEMA', @level0name = N'gl', @level1type = N'TABLE', @level1name = N'journal_line', @level2type = N'COLUMN', @level2name = N'debit_amount';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'대변금액', @level0type = N'SCHEMA', @level0name = N'gl', @level1type = N'TABLE', @level1name = N'journal_line', @level2type = N'COLUMN', @level2name = N'credit_amount';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'통화코드', @level0type = N'SCHEMA', @level0name = N'gl', @level1type = N'TABLE', @level1name = N'journal_line', @level2type = N'COLUMN', @level2name = N'currency_code';
GO

CREATE SCHEMA [ifrs17];
GO

CREATE TABLE [ifrs17].[contract_group] (
    [group_id] CHAR(12) NOT NULL,
    [portfolio_code] CHAR(3) NULL,
    [cohort_year] SMALLINT NULL,
    [measurement_model] CHAR(3) NULL,
    [onerous_flag] BIT NULL,
    CONSTRAINT [PK_ifrs17_contract_group] PRIMARY KEY ([group_id])
);
GO
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'보험계약집합 ID', @level0type = N'SCHEMA', @level0name = N'ifrs17', @level1type = N'TABLE', @level1name = N'contract_group', @level2type = N'COLUMN', @level2name = N'group_id';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'보종코드', @level0type = N'SCHEMA', @level0name = N'ifrs17', @level1type = N'TABLE', @level1name = N'contract_group', @level2type = N'COLUMN', @level2name = N'portfolio_code';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'발행연도 코호트', @level0type = N'SCHEMA', @level0name = N'ifrs17', @level1type = N'TABLE', @level1name = N'contract_group', @level2type = N'COLUMN', @level2name = N'cohort_year';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'측정모형', @level0type = N'SCHEMA', @level0name = N'ifrs17', @level1type = N'TABLE', @level1name = N'contract_group', @level2type = N'COLUMN', @level2name = N'measurement_model';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'손실부담계약 여부', @level0type = N'SCHEMA', @level0name = N'ifrs17', @level1type = N'TABLE', @level1name = N'contract_group', @level2type = N'COLUMN', @level2name = N'onerous_flag';
GO

CREATE TABLE [ifrs17].[lic_balance] (
    [group_id] CHAR(12) NOT NULL,
    [valuation_date] DATE NOT NULL,
    [accident_year] SMALLINT NOT NULL,
    [pv_future_cash_flows] DECIMAL(18,2) NULL,
    [risk_adjustment] DECIMAL(18,2) NULL,
    [discount_rate] DECIMAL(7,5) NULL,
    CONSTRAINT [PK_ifrs17_lic_balance] PRIMARY KEY ([group_id], [valuation_date], [accident_year])
);
GO
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'보험계약집합 ID', @level0type = N'SCHEMA', @level0name = N'ifrs17', @level1type = N'TABLE', @level1name = N'lic_balance', @level2type = N'COLUMN', @level2name = N'group_id';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'평가기준일', @level0type = N'SCHEMA', @level0name = N'ifrs17', @level1type = N'TABLE', @level1name = N'lic_balance', @level2type = N'COLUMN', @level2name = N'valuation_date';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'사고연도', @level0type = N'SCHEMA', @level0name = N'ifrs17', @level1type = N'TABLE', @level1name = N'lic_balance', @level2type = N'COLUMN', @level2name = N'accident_year';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'미래현금흐름의 현재가치', @level0type = N'SCHEMA', @level0name = N'ifrs17', @level1type = N'TABLE', @level1name = N'lic_balance', @level2type = N'COLUMN', @level2name = N'pv_future_cash_flows';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'위험조정', @level0type = N'SCHEMA', @level0name = N'ifrs17', @level1type = N'TABLE', @level1name = N'lic_balance', @level2type = N'COLUMN', @level2name = N'risk_adjustment';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'할인율', @level0type = N'SCHEMA', @level0name = N'ifrs17', @level1type = N'TABLE', @level1name = N'lic_balance', @level2type = N'COLUMN', @level2name = N'discount_rate';
GO

CREATE TABLE [ifrs17].[lrc_balance] (
    [group_id] CHAR(12) NOT NULL,
    [valuation_date] DATE NOT NULL,
    [lrc_excl_loss_component] DECIMAL(18,2) NULL,
    [loss_component] DECIMAL(18,2) NULL,
    [deferred_acquisition] DECIMAL(18,2) NULL,
    CONSTRAINT [PK_ifrs17_lrc_balance] PRIMARY KEY ([group_id], [valuation_date])
);
GO
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'보험계약집합 ID', @level0type = N'SCHEMA', @level0name = N'ifrs17', @level1type = N'TABLE', @level1name = N'lrc_balance', @level2type = N'COLUMN', @level2name = N'group_id';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'평가기준일', @level0type = N'SCHEMA', @level0name = N'ifrs17', @level1type = N'TABLE', @level1name = N'lrc_balance', @level2type = N'COLUMN', @level2name = N'valuation_date';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'잔여보장요소', @level0type = N'SCHEMA', @level0name = N'ifrs17', @level1type = N'TABLE', @level1name = N'lrc_balance', @level2type = N'COLUMN', @level2name = N'lrc_excl_loss_component';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'손실요소', @level0type = N'SCHEMA', @level0name = N'ifrs17', @level1type = N'TABLE', @level1name = N'lrc_balance', @level2type = N'COLUMN', @level2name = N'loss_component';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'보험취득현금흐름', @level0type = N'SCHEMA', @level0name = N'ifrs17', @level1type = N'TABLE', @level1name = N'lrc_balance', @level2type = N'COLUMN', @level2name = N'deferred_acquisition';
GO

CREATE SCHEMA [sii];
GO

CREATE TABLE [sii].[qrt_s0501] (
    [reporting_date] DATE NOT NULL,
    [row_code] CHAR(5) NOT NULL,
    [column_code] CHAR(5) NOT NULL,
    [amount_eur_k] DECIMAL(18,0) NULL,
    CONSTRAINT [PK_sii_qrt_s0501] PRIMARY KEY ([reporting_date], [row_code], [column_code])
);
GO
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'평가기준일', @level0type = N'SCHEMA', @level0name = N'sii', @level1type = N'TABLE', @level1name = N'qrt_s0501', @level2type = N'COLUMN', @level2name = N'reporting_date';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'보고서식 행 코드', @level0type = N'SCHEMA', @level0name = N'sii', @level1type = N'TABLE', @level1name = N'qrt_s0501', @level2type = N'COLUMN', @level2name = N'row_code';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'보고서식 열 코드', @level0type = N'SCHEMA', @level0name = N'sii', @level1type = N'TABLE', @level1name = N'qrt_s0501', @level2type = N'COLUMN', @level2name = N'column_code';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'금액', @level0type = N'SCHEMA', @level0name = N'sii', @level1type = N'TABLE', @level1name = N'qrt_s0501', @level2type = N'COLUMN', @level2name = N'amount_eur_k';
GO

CREATE TABLE [sii].[qrt_s0201] (
    [reporting_date] DATE NOT NULL,
    [row_code] CHAR(5) NOT NULL,
    [solvency_ii_value_eur_k] DECIMAL(18,0) NULL,
    CONSTRAINT [PK_sii_qrt_s0201] PRIMARY KEY ([reporting_date], [row_code])
);
GO
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'평가기준일', @level0type = N'SCHEMA', @level0name = N'sii', @level1type = N'TABLE', @level1name = N'qrt_s0201', @level2type = N'COLUMN', @level2name = N'reporting_date';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'보고서식 행 코드', @level0type = N'SCHEMA', @level0name = N'sii', @level1type = N'TABLE', @level1name = N'qrt_s0201', @level2type = N'COLUMN', @level2name = N'row_code';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'금액', @level0type = N'SCHEMA', @level0name = N'sii', @level1type = N'TABLE', @level1name = N'qrt_s0201', @level2type = N'COLUMN', @level2name = N'solvency_ii_value_eur_k';
GO

CREATE SCHEMA [ri];
GO

CREATE TABLE [ri].[reinsurer] (
    [reinsurer_id] INT NOT NULL,
    [reinsurer_name] NVARCHAR(120) NULL,
    [lei] CHAR(20) NULL,
    [credit_quality_step] TINYINT NULL,
    [country_code] CHAR(2) NULL,
    CONSTRAINT [PK_ri_reinsurer] PRIMARY KEY ([reinsurer_id])
);
GO
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'재보험자 ID', @level0type = N'SCHEMA', @level0name = N'ri', @level1type = N'TABLE', @level1name = N'reinsurer', @level2type = N'COLUMN', @level2name = N'reinsurer_id';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'법인명', @level0type = N'SCHEMA', @level0name = N'ri', @level1type = N'TABLE', @level1name = N'reinsurer', @level2type = N'COLUMN', @level2name = N'reinsurer_name';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'법인식별기호(LEI)', @level0type = N'SCHEMA', @level0name = N'ri', @level1type = N'TABLE', @level1name = N'reinsurer', @level2type = N'COLUMN', @level2name = N'lei';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'신용등급단계(CQS)', @level0type = N'SCHEMA', @level0name = N'ri', @level1type = N'TABLE', @level1name = N'reinsurer', @level2type = N'COLUMN', @level2name = N'credit_quality_step';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'국가코드', @level0type = N'SCHEMA', @level0name = N'ri', @level1type = N'TABLE', @level1name = N'reinsurer', @level2type = N'COLUMN', @level2name = N'country_code';
GO

CREATE TABLE [ri].[treaty] (
    [treaty_id] CHAR(12) NOT NULL,
    [layer_no] TINYINT NOT NULL,
    [treaty_type] NVARCHAR(30) NULL,
    [inception_date] DATE NULL,
    [attachment_eur] DECIMAL(18,2) NULL,
    [limit_eur] DECIMAL(18,2) NULL,
    [rate_on_line] DECIMAL(7,5) NULL,
    [deposit_premium_eur] DECIMAL(18,2) NULL,
    CONSTRAINT [PK_ri_treaty] PRIMARY KEY ([treaty_id], [layer_no])
);
GO
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'특약 ID', @level0type = N'SCHEMA', @level0name = N'ri', @level1type = N'TABLE', @level1name = N'treaty', @level2type = N'COLUMN', @level2name = N'treaty_id';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'레이어번호', @level0type = N'SCHEMA', @level0name = N'ri', @level1type = N'TABLE', @level1name = N'treaty', @level2type = N'COLUMN', @level2name = N'layer_no';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'특약유형', @level0type = N'SCHEMA', @level0name = N'ri', @level1type = N'TABLE', @level1name = N'treaty', @level2type = N'COLUMN', @level2name = N'treaty_type';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'보험시기', @level0type = N'SCHEMA', @level0name = N'ri', @level1type = N'TABLE', @level1name = N'treaty', @level2type = N'COLUMN', @level2name = N'inception_date';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'개시점', @level0type = N'SCHEMA', @level0name = N'ri', @level1type = N'TABLE', @level1name = N'treaty', @level2type = N'COLUMN', @level2name = N'attachment_eur';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'보상한도액', @level0type = N'SCHEMA', @level0name = N'ri', @level1type = N'TABLE', @level1name = N'treaty', @level2type = N'COLUMN', @level2name = N'limit_eur';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'ROL(한도 대비 재보험료율)', @level0type = N'SCHEMA', @level0name = N'ri', @level1type = N'TABLE', @level1name = N'treaty', @level2type = N'COLUMN', @level2name = N'rate_on_line';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'출재보험료', @level0type = N'SCHEMA', @level0name = N'ri', @level1type = N'TABLE', @level1name = N'treaty', @level2type = N'COLUMN', @level2name = N'deposit_premium_eur';
GO

CREATE TABLE [ri].[treaty_share] (
    [treaty_id] CHAR(12) NOT NULL,
    [reinsurer_id] INT NOT NULL,
    [share] DECIMAL(5,4) NULL,
    CONSTRAINT [PK_ri_treaty_share] PRIMARY KEY ([treaty_id], [reinsurer_id])
);
GO
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'특약 ID', @level0type = N'SCHEMA', @level0name = N'ri', @level1type = N'TABLE', @level1name = N'treaty_share', @level2type = N'COLUMN', @level2name = N'treaty_id';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'재보험자 ID', @level0type = N'SCHEMA', @level0name = N'ri', @level1type = N'TABLE', @level1name = N'treaty_share', @level2type = N'COLUMN', @level2name = N'reinsurer_id';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'재보험자 인수비율', @level0type = N'SCHEMA', @level0name = N'ri', @level1type = N'TABLE', @level1name = N'treaty_share', @level2type = N'COLUMN', @level2name = N'share';
GO

CREATE TABLE [ri].[recovery] (
    [recovery_id] BIGINT NOT NULL,
    [treaty_id] CHAR(12) NULL,
    [layer_no] TINYINT NULL,
    [event_code] NVARCHAR(20) NULL,
    [claim_number] CHAR(18) NULL,
    [advised_date] DATE NULL,
    [recovery_eur] DECIMAL(18,2) NULL,
    [reinstatement_premium_eur] DECIMAL(18,2) NULL,
    [collected_eur] DECIMAL(18,2) NULL,
    CONSTRAINT [PK_ri_recovery] PRIMARY KEY ([recovery_id])
);
GO
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'회수 ID', @level0type = N'SCHEMA', @level0name = N'ri', @level1type = N'TABLE', @level1name = N'recovery', @level2type = N'COLUMN', @level2name = N'recovery_id';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'특약 ID', @level0type = N'SCHEMA', @level0name = N'ri', @level1type = N'TABLE', @level1name = N'recovery', @level2type = N'COLUMN', @level2name = N'treaty_id';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'레이어번호', @level0type = N'SCHEMA', @level0name = N'ri', @level1type = N'TABLE', @level1name = N'recovery', @level2type = N'COLUMN', @level2name = N'layer_no';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'자연재해사건코드', @level0type = N'SCHEMA', @level0name = N'ri', @level1type = N'TABLE', @level1name = N'recovery', @level2type = N'COLUMN', @level2name = N'event_code';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'사고번호', @level0type = N'SCHEMA', @level0name = N'ri', @level1type = N'TABLE', @level1name = N'recovery', @level2type = N'COLUMN', @level2name = N'claim_number';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'사고접수일자', @level0type = N'SCHEMA', @level0name = N'ri', @level1type = N'TABLE', @level1name = N'recovery', @level2type = N'COLUMN', @level2name = N'advised_date';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'재보험금 회수액', @level0type = N'SCHEMA', @level0name = N'ri', @level1type = N'TABLE', @level1name = N'recovery', @level2type = N'COLUMN', @level2name = N'recovery_eur';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'복원보험료', @level0type = N'SCHEMA', @level0name = N'ri', @level1type = N'TABLE', @level1name = N'recovery', @level2type = N'COLUMN', @level2name = N'reinstatement_premium_eur';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'금액', @level0type = N'SCHEMA', @level0name = N'ri', @level1type = N'TABLE', @level1name = N'recovery', @level2type = N'COLUMN', @level2name = N'collected_eur';
GO

CREATE SCHEMA [inv];
GO

CREATE TABLE [inv].[holding] (
    [valuation_date] DATE NOT NULL,
    [isin] CHAR(12) NOT NULL,
    [issuer_lei] CHAR(20) NULL,
    [asset_class] NVARCHAR(20) NULL,
    [market_value_eur] DECIMAL(18,2) NULL,
    [modified_duration] DECIMAL(7,3) NULL,
    [credit_quality_step] TINYINT NULL,
    CONSTRAINT [PK_inv_holding] PRIMARY KEY ([valuation_date], [isin])
);
GO
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'평가기준일', @level0type = N'SCHEMA', @level0name = N'inv', @level1type = N'TABLE', @level1name = N'holding', @level2type = N'COLUMN', @level2name = N'valuation_date';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'증권식별코드(ISIN)', @level0type = N'SCHEMA', @level0name = N'inv', @level1type = N'TABLE', @level1name = N'holding', @level2type = N'COLUMN', @level2name = N'isin';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'법인식별기호(LEI)', @level0type = N'SCHEMA', @level0name = N'inv', @level1type = N'TABLE', @level1name = N'holding', @level2type = N'COLUMN', @level2name = N'issuer_lei';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'자산군', @level0type = N'SCHEMA', @level0name = N'inv', @level1type = N'TABLE', @level1name = N'holding', @level2type = N'COLUMN', @level2name = N'asset_class';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'시가', @level0type = N'SCHEMA', @level0name = N'inv', @level1type = N'TABLE', @level1name = N'holding', @level2type = N'COLUMN', @level2name = N'market_value_eur';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'수정 듀레이션', @level0type = N'SCHEMA', @level0name = N'inv', @level1type = N'TABLE', @level1name = N'holding', @level2type = N'COLUMN', @level2name = N'modified_duration';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'신용등급단계(CQS)', @level0type = N'SCHEMA', @level0name = N'inv', @level1type = N'TABLE', @level1name = N'holding', @level2type = N'COLUMN', @level2name = N'credit_quality_step';
GO

