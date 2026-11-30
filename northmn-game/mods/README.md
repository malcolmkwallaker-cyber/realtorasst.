# Custom North Desk listings

Import a JSON array from **Phone → Ledger → Custom listing data**. Each listing needs a unique lowercase ID starting with `mod-`, a name, a mapped town, a base house, and road offsets in metres. An optional client name replaces the generated buyer. Keep a copy of the pack with a career backup when moving browsers.

```json
[{"id":"mod-aspen-path","name":"Aspen Path cottage","town":"Grand Rapids","baseId":"ramble","dx":320,"dz":580,"client":"Ari Rivers"}]
```

Available towns are Grand Rapids, Hibbing, Coleraine, Duluth, Tower and Virginia. Valid bases are ramble, range, cabin, hoyt and duluth. Importing adds listings on the next launch. The existing market calendar and rank requirements apply.
