## What changed

<!-- A few sentences is enough. Link an issue if you have one, for example "Closes #123". -->

## Checklist

Check what applies. A short pull request is easier to review, and a first draft is welcome.

- [ ] I read [CONTRIBUTING.md](https://github.com/CPAtoCybersecurity/csf_profile/blob/main/CONTRIBUTING.md)
- [ ] This pull request is limited to one fix, one feature, or one subcategory
- [ ] I commented on the issue to claim it (leave this unchecked if there is no issue)
- [ ] For application code, `npm test -- --watchAll=false` passes
- [ ] For a test procedure, the file is under `ASSESSMENT_CATALOG/3_Test_Procedures/<FUNCTION>/<ID>.md` and follows the house format. A good example is [DE.CM-03](https://github.com/CPAtoCybersecurity/csf_profile/blob/main/ASSESSMENT_CATALOG/3_Test_Procedures/DE/DE.CM-03.md)
- [ ] If catalog Markdown changed, the generated procedure bank and comprehensive assessment data are committed

If this pull request changes catalog Markdown, run `node scripts/generate-procedure-bank.mjs` and `node scripts/generate-comprehensive-assessment.mjs` and commit the generated files.
