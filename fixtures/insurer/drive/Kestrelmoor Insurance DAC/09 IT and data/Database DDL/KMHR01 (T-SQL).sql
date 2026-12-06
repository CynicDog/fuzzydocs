-- KMHR01: HR and payroll (SQL Server)
-- Exported 2025-12-31 by Database Administration with SQL Server Management Studio, Script Table as CREATE. Business terms as comments, from the data dictionary.

CREATE SCHEMA [hr];
GO

CREATE TABLE [hr].[EMPLOYEE] (
    [EMP_NO] CHAR(8) NOT NULL,
    [FIRST_NAME] NVARCHAR(40) NULL,
    [SURNAME] NVARCHAR(60) NULL,
    [DOB] DATE NULL,
    [PPS_NUMBER] CHAR(9) NULL,
    [GENDER_CD] CHAR(1) NULL,
    [HOME_ADDRESS] NVARCHAR(200) NULL,
    [PERSONAL_EMAIL] NVARCHAR(120) NULL,
    [BANK_ACCT_NO] NVARCHAR(34) NULL,
    [HIRE_DATE] DATE NULL,
    [LEAVE_DATE] DATE NULL,
    [LOCATION_CD] CHAR(3) NULL,
    [ORG_UNIT_CD] CHAR(6) NULL,
    CONSTRAINT [PK_hr_EMPLOYEE] PRIMARY KEY ([EMP_NO])
);
GO
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Employee Identifier', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'EMPLOYEE', @level2type = N'COLUMN', @level2name = N'EMP_NO';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Given Name', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'EMPLOYEE', @level2type = N'COLUMN', @level2name = N'FIRST_NAME';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Family Name', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'EMPLOYEE', @level2type = N'COLUMN', @level2name = N'SURNAME';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Birth Date', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'EMPLOYEE', @level2type = N'COLUMN', @level2name = N'DOB';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'National Identifier', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'EMPLOYEE', @level2type = N'COLUMN', @level2name = N'PPS_NUMBER';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Gender Code', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'EMPLOYEE', @level2type = N'COLUMN', @level2name = N'GENDER_CD';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Postal Address', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'EMPLOYEE', @level2type = N'COLUMN', @level2name = N'HOME_ADDRESS';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Email Address', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'EMPLOYEE', @level2type = N'COLUMN', @level2name = N'PERSONAL_EMAIL';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Bank Account Number', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'EMPLOYEE', @level2type = N'COLUMN', @level2name = N'BANK_ACCT_NO';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Hire Date', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'EMPLOYEE', @level2type = N'COLUMN', @level2name = N'HIRE_DATE';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Termination Date', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'EMPLOYEE', @level2type = N'COLUMN', @level2name = N'LEAVE_DATE';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Location Code', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'EMPLOYEE', @level2type = N'COLUMN', @level2name = N'LOCATION_CD';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Department Code', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'EMPLOYEE', @level2type = N'COLUMN', @level2name = N'ORG_UNIT_CD';
GO

CREATE TABLE [hr].[POSITION] (
    [EMP_NO] CHAR(8) NOT NULL,
    [VALID_FROM] DATE NOT NULL,
    [JOB_TITLE] NVARCHAR(80) NULL,
    [GRADE_CD] CHAR(3) NULL,
    [FTE] DECIMAL(4,3) NULL,
    [ANNUAL_SALARY] DECIMAL(12,2) NULL,
    [MANAGER_EMP_NO] CHAR(8) NULL,
    [IDENTIFIED_STAFF_FLAG] BIT NULL,
    CONSTRAINT [PK_hr_POSITION] PRIMARY KEY ([EMP_NO], [VALID_FROM])
);
GO
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Employee Identifier', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'POSITION', @level2type = N'COLUMN', @level2name = N'EMP_NO';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Effective Date', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'POSITION', @level2type = N'COLUMN', @level2name = N'VALID_FROM';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Job Title', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'POSITION', @level2type = N'COLUMN', @level2name = N'JOB_TITLE';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Pay Grade', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'POSITION', @level2type = N'COLUMN', @level2name = N'GRADE_CD';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Full-Time Equivalent', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'POSITION', @level2type = N'COLUMN', @level2name = N'FTE';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Base Salary', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'POSITION', @level2type = N'COLUMN', @level2name = N'ANNUAL_SALARY';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Employee Identifier', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'POSITION', @level2type = N'COLUMN', @level2name = N'MANAGER_EMP_NO';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Identified Staff Indicator', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'POSITION', @level2type = N'COLUMN', @level2name = N'IDENTIFIED_STAFF_FLAG';
GO

CREATE TABLE [hr].[ABSENCE] (
    [EMP_NO] CHAR(8) NOT NULL,
    [START_DATE] DATE NOT NULL,
    [END_DATE] DATE NULL,
    [ABSENCE_TYPE] NVARCHAR(20) NULL,
    [SICK_REASON] NVARCHAR(200) NULL,
    CONSTRAINT [PK_hr_ABSENCE] PRIMARY KEY ([EMP_NO], [START_DATE])
);
GO
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Employee Identifier', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'ABSENCE', @level2type = N'COLUMN', @level2name = N'EMP_NO';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Start Date', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'ABSENCE', @level2type = N'COLUMN', @level2name = N'START_DATE';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'End Date', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'ABSENCE', @level2type = N'COLUMN', @level2name = N'END_DATE';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Absence Type', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'ABSENCE', @level2type = N'COLUMN', @level2name = N'ABSENCE_TYPE';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Absence Reason', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'ABSENCE', @level2type = N'COLUMN', @level2name = N'SICK_REASON';
GO

CREATE TABLE [hr].[PAYROLL_LINE] (
    [PAY_PERIOD] CHAR(7) NOT NULL,
    [EMP_NO] CHAR(8) NOT NULL,
    [PAY_ELEMENT] NVARCHAR(20) NOT NULL,
    [AMOUNT] DECIMAL(12,2) NULL,
    CONSTRAINT [PK_hr_PAYROLL_LINE] PRIMARY KEY ([PAY_PERIOD], [EMP_NO], [PAY_ELEMENT])
);
GO
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Fiscal Period', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'PAYROLL_LINE', @level2type = N'COLUMN', @level2name = N'PAY_PERIOD';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Employee Identifier', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'PAYROLL_LINE', @level2type = N'COLUMN', @level2name = N'EMP_NO';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Pay Element', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'PAYROLL_LINE', @level2type = N'COLUMN', @level2name = N'PAY_ELEMENT';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Amount', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'PAYROLL_LINE', @level2type = N'COLUMN', @level2name = N'AMOUNT';
GO

CREATE TABLE [hr].[ORG_UNIT] (
    [ORG_UNIT_CD] CHAR(6) NOT NULL,
    [ORG_UNIT_NAME] NVARCHAR(80) NULL,
    [FUNCTION_NAME] NVARCHAR(60) NULL,
    [PARENT_CD] CHAR(6) NULL,
    [HEAD_EMP_NO] CHAR(8) NULL,
    CONSTRAINT [PK_hr_ORG_UNIT] PRIMARY KEY ([ORG_UNIT_CD])
);
GO
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Department Code', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'ORG_UNIT', @level2type = N'COLUMN', @level2name = N'ORG_UNIT_CD';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Department Name', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'ORG_UNIT', @level2type = N'COLUMN', @level2name = N'ORG_UNIT_NAME';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Business Function', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'ORG_UNIT', @level2type = N'COLUMN', @level2name = N'FUNCTION_NAME';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Department Code', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'ORG_UNIT', @level2type = N'COLUMN', @level2name = N'PARENT_CD';
EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N'Employee Identifier', @level0type = N'SCHEMA', @level0name = N'hr', @level1type = N'TABLE', @level1name = N'ORG_UNIT', @level2type = N'COLUMN', @level2name = N'HEAD_EMP_NO';
GO

