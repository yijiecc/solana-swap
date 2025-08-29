import { createCodamaConfig } from "gill";

export default createCodamaConfig({
  idl: "target/idl/swap.json",
  clientJs: "target/generated",
});
