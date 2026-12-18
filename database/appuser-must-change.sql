-- AppUser.MustChangePassword: set when an account is created or an administrator resets its password
-- (the user then signs in with a one-time password and must choose a new one). Idempotent.
IF COL_LENGTH('dbo.AppUser', 'MustChangePassword') IS NULL
    ALTER TABLE dbo.AppUser ADD MustChangePassword bit NOT NULL
        CONSTRAINT DF_AppUser_MustChangePassword DEFAULT (0);
GO
