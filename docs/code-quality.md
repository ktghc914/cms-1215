# Code quality (SonarQube)

- Server `http://sonarqube-aicc.westus2.cloudapp.azure.com:9000/` · project key `ktghc914-cms-1215` · [dashboard](http://sonarqube-aicc.westus2.cloudapp.azure.com:9000/dashboard?id=ktghc914-cms-1215)
- **Standing target:** every feature branch keeps Overall Code at **A / A / A / A** (Security, Reliability, Maintainability, Security Review) with **100 % hotspots reviewed**. New findings are fixed, never suppressed.
- Re-scan from `c:\dev\cms` with the analysis token in `$env:SONAR_TOKEN` (never write it into a file, commit or PR; the repo is public):
  ```powershell
  dotnet sonarscanner begin /k:"ktghc914-cms-1215" /n:"ktghc914-cms-1215" /d:sonar.host.url="http://sonarqube-aicc.westus2.cloudapp.azure.com:9000" /d:sonar.token="$env:SONAR_TOKEN" /d:sonar.projectBaseDir="c:\dev\cms" /d:sonar.projectDescription="ktghc914-cms-1215" /d:sonar.exclusions="**/node_modules/**,**/dist/**,**/.angular/**,**/bin/**,**/obj/**"
  dotnet build src\CMS.slnx --no-incremental
  dotnet sonarscanner end /d:sonar.token="$env:SONAR_TOKEN"
  ```
  Run it in PowerShell (the Bash tool mangles the path); the API must be stopped so the build doesn't hit locked DLLs.
- Rules distilled from past findings: [conventions-api.md](conventions-api.md#code-quality-sonarqube--s6964-s2068-cs86028604) · [conventions-ui.md](conventions-ui.md#code-quality-sonarqube--table-scope-s9383-s2871-s6853)
